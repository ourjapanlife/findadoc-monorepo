# Architecture

## System Overview

Find a Doc is three apps in one monorepo, sharing the types generated from one GraphQL schema:

```
┌─────────────────┐     GraphQL     ┌──────────────────┐     SQL      ┌─────────────────┐
│    apps/web     │ ◄─────────────► │   apps/server    │ ◄──────────► │  Amazon RDS     │
│  (Nuxt 4 site)  │                 │ (Apollo GraphQL) │              │  (PostgreSQL)   │
└─────────────────┘                 └──────────────────┘              └─────────────────┘
                                             ▲
                                             │ GraphQL
                                    ┌────────┴─────────┐
                                    │    apps/mcp      │ ◄── MCP / REST ── AI assistants
                                    │   (MCP server)   │
                                    └──────────────────┘
```

### Website (`apps/web`)

- **Framework**: Nuxt 4, prerendered with `nuxi generate` and hosted on AWS Amplify. It extends the shared layer `packages/web-base`
- **UI**: Vue 3 Composition API with Tailwind CSS
- **State**: Pinia stores for UI state only (filters, modals, unsaved edits)
- **Server data**: TanStack Query (`@tanstack/vue-query`). See [Fetching data in the web app](#fetching-data-in-the-web-app)
- **API**: GraphQL via `graphql-request`
- **Auth**: none. The site signs nobody in: moderators use the admin app and clinic staff the clinics app
- **Maps**: Google Maps API for provider locations
- **i18n**: Nuxt i18n supporting 13 languages. Clinic and doctor pages are prerendered in English and Japanese. Hub and facet pages are prerendered in English, Japanese, Chinese, Vietnamese, and Korean (`HUB_PRERENDER_LOCALE_CODES` in `packages/web-base/utils/localePath.ts`)
- **Clinic landings**: a hosted page is a `clinic_sites` row. That id is what an account (`clinic_memberships`) and a future CRM attach to. The showcase directory facility is `c32c316a-a368-499b-abaf-c5c973cb67e5`. The seed leaves that row unresolved, because the page has no municipality. The address to share is `https://{slug}.findadoc.jp/`. That host opens the clinic at `/`. Book always opens the book app at `book.findadoc.jp/{facilityId}` (a clinic hostname `/book` redirects there, and so do the site's old `/book/*` paths). The same URL works for a directory clinic with no hosted page. Find a Doc owns the intake fields. The clinic owns allowed visit lengths (15, 30, 45, or 60 minutes), weekly hours in Japan time, extra open windows, and closures. Optional query params are `duration`, `start`, `practitioner`, `form`, and `service`. Submissions store answers, S3 (or local) uploads, and a SES notify when configured. Open starts are weekly hours plus painted extra windows, minus closures and held appointments (`apps/server/docs/booking-access.md`). Staff set weekly hours in Settings and close days or blocks on a FullCalendar editor, for the whole clinic or one doctor; each doctor with their own hours is booked separately. Patients filter by language, pick a doctor or any doctor, and pick a start that fits the chosen duration. Starts are every 15 minutes when the clinic offers a 15- or 45-minute visit, and every 30 minutes from each doctor's start time otherwise (`slotStepMinutes`); the API refuses a start off that grid. My-page lists booking submissions read-only (no answer editing). Identity / insurance uploads get a short `retain_until`, and the `findadoc-booking-purge` Lambda deletes them once a day. The same Lambda erases booking answers 90 days after the visit, and a cancel or decline erases them at once. It clears a cancel or decline note 90 days after the visit or the status change, whichever is first — see `apps/server/docs/booking-retention.md`. It also clears submission notes (`submissions.notes`) 90 days after a moderator decides, or 365 days after submit when nobody does, and keeps notes out of the audit log — see `apps/server/docs/submission-retention.md`. The booking form, open slots, upload, and submit need no sign-in, but the Book page sits behind the same `?preview=1` cookie as the clinic landings while `CLINIC_LANDING_MODE` is `preview`: without it the Book page is a 404, and the directory clinic page adds its Book button in the browser only, so it is never in the prerendered HTML. The patient's `/manage` link is not gated. The staff booking list and the availability calendar are in the clinics app, behind sign-in. The clinic landing has no Find a Doc header, only the Find a Doc “Powered by” footer. The canonical clinic URL is the subdomain. DNS stays in Route 53. `?preview=1` sets a cookie. Without it the page is a 404, stays noindex, and stays out of the sitemap. There is no environment variable. The clinic breadcrumb, `/clinic/{slug}`, and `/clinic/{prefecture}/{city}/{slug}--{id}` redirect to it. The link preview uses the clinic’s icon. A stored theme primary recolors that page’s header and buttons. The same `clinic_sites.theme` jsonb holds the clinic branding: `displayName`, `wordmark` (`ja` and `en`), and `logoPath` (a static path, like `hero_path`; there is no logo upload). `BookingForm`, `BookingClinic`, and `PatientBookingView` return it as `branding`, which is null without a non-draft clinic site. The book app's Book and manage pages use the branded layout, and the clinics app brands its dashboard the same way: the clinic logo or wordmark in the header, its colour, and the “Powered by” footer. It falls back to the Find a Doc header and footer while the page loads and when `branding` is null. Each clinic chooses its page languages: the page exists only in the site locales that have a `clinic_site_locales` row. Its language switcher, generated HTML, sitemap rows, and hreflang list only those, and any other locale redirects to English.

### API (`apps/server`)

- **Runtime**: Node.js with TypeScript
- **API**: Apollo Server on Fastify
- **Schema**: `apps/server/src/typeDefs/schema.graphql`, the only GraphQL schema in the repo
- **Database**: Amazon RDS for PostgreSQL in Tokyo, with migrations in `apps/server/supabase/migrations` applied on every deploy. The API queries it with Kysely
- **Production**: AWS Lambda behind CloudFront at `api.findadoc.jp`, deployed with the CDK app in `infra/`
- **Caching**: `apps/server/src/publicCache.ts` sets `Cache-Control` on every response (#242). A response is `public, max-age=60` only when the caller sent no token, every root field is on `PUBLIC_CACHEABLE_QUERY_FIELDS`, and nothing failed. Everything else is `private, no-store`. Add a field to that list only when its answer is the same for every signed-out visitor: it reads no user, IP, country, token, or rate limit. Booking, upload, moderation, and user fields never go there. `__tests__/publicCache.test.ts` checks the list
- **Limits**: `apps/server/src/validation/operationLimits.ts` refuses a request with more than 60 root fields or aliases, nesting deeper than 10, or the same root list twice (`OPERATION_TOO_LARGE`). Production turns off introspection and the Apollo landing page. The schema is `apps/server/src/typeDefs/schema.graphql`; a local API (`pnpm dev:server`) still answers introspection. `https://www.findadoc.jp/graphql.json` names the endpoint only, not the types. CORS allows Find a Doc's own hosts and the `main` and `pr-N` branches of our own Amplify apps, whose ids the API stack reads from SSM at deploy time and passes to the API as `AMPLIFY_APP_IDS` (`amplifyAppIdParameterName` in `infra/lib/environment.ts`). Signed-out writes and Maps lookups have per-address budgets in `apps/server/src/booking/rateLimits.ts`. CloudFront adds HSTS, `nosniff`, frame denial, and `no-referrer` to every API and MCP answer (`infra/lib/functionUrlEdge.ts`)
- **CSRF**: Apollo's built-in check is off and `csrfPreventionPlugin` keeps its rule. A request without a preflight (a form post, or a GET with no `x-apollo-operation-name` header) may only run a query on the public list, so a public read can be a plain, cacheable GET
- **Lookup tables**: prefecture and city lists stay in Lambda memory for 10 minutes (`src/lookupCache.ts`)
- **Filter vocabulary**: `specialties`, `specialtyCategories`, and `languages` return the specialty, category, and language codes with English and Japanese labels (#24). Clients read them instead of introspecting the schema. `languages` returns only the search facets unless `publishedOnly` is false. The labels and the category map live in `packages/utils`, so these queries read no database and are on the public list
- **Edge**: the API's CloudFront distribution caches a GET only when the API marked it `public` (`infra/lib/functionUrlEdge.ts`, `cachePublicReads`). The cache key is the query string, `Origin`, and `Authorization`. Error responses are never cached. POST, OPTIONS, booking, and signed-in reads always reach the API. The MCP server sends its reads as GET, so they share the cache

### Admin App (`apps/admin`)

- **Host**: `admin.findadoc.jp`, its own Amplify app and deploy workflow
- **Framework**: a static Nuxt single-page app on `packages/web-base`, signed in with Auth0
- **Purpose**: moderation and admin work for signed-in moderators and admins. See [Admin App](admin-app.md)

### Clinics App (`apps/clinics`)

- **Host**: `clinics.findadoc.jp`, its own Amplify app and deploy workflow. Clinics know it as Find a Doc for Clinics
- **Framework**: a static Nuxt single-page app on `packages/web-base`, signed in with Auth0
- **Purpose**: the clinic dashboard for signed-in clinic owners and staff: booking requests, the calendar, settings, team, and export. A clinic that does not take bookings can still claim and manage its listing here, and doctors manage their own profiles. See [Clinics App](clinics-app.md) and [Listing Verification](listing-verification.md)

### Book App (`apps/book`)

- **Host**: `book.findadoc.jp`, its own Amplify app and deploy workflow
- **Framework**: a static Nuxt single-page app on `packages/web-base`. Nobody signs in
- **Purpose**: a patient books a clinic visit and manages it from the link in their email. See [Book App](book-app.md)

### MCP Server (`apps/mcp`)

- **Protocol**: Model Context Protocol over Streamable HTTP and STDIO
- **Purpose**: Exposes healthcare provider data to AI assistants, and the same tools as REST endpoints

### Shared Packages

| Package | Purpose |
|---------|---------|
| `packages/graphql` | `@findadoc/graphql`, TypeScript types generated from the schema. Regenerate with `pnpm generate` |
| `packages/utils` | `@findadoc/utils`, checks, helpers, and the specialty and language vocabulary shared by the site and the API |
| `packages/tsconfig` | Shared TypeScript config |
| `packages/web-base` | `@findadoc/web-base`, the Nuxt layer every web app extends: the theme and fonts, i18n with the shared messages, the GraphQL client and selections, vue-query, Sentry, toasts, the confirmation dialog, the unsaved-changes guard, SVG icons, and the directory helpers the site and the admin app both use (`utils/`, `stores/`, `composables/`). Sign-in, analytics, and consent are not in it. An app that signs people in registers a token provider (`setAuthTokenProvider` in `utils/authToken.ts`) |

## Website Directory Structure

| Directory | Purpose |
|-----------|---------|
| `apps/web/components/` | Reusable Vue components |
| `apps/web/pages/` | Route pages (auto-registered by Nuxt) |
| `apps/web/stores/` | Pinia stores (UI state) |
| `apps/web/i18n/locales/` | Translation files, checked against `en.json` |
| `apps/web/assets/` | Uncompiled assets (CSS, images, fonts) |
| `apps/web/typedefs/` | TypeScript type definitions |
| `apps/web/public/` | Static files served at root (e.g., `robots.txt`) |

## Data Flow

1. Users search for healthcare providers on [findadoc.jp](https://www.findadoc.jp)
2. The website sends GraphQL queries to the API
3. The API resolves queries against the PostgreSQL database on Amazon RDS
4. Results are returned and displayed on an interactive map with provider details

## Fetching data in the web app

The web app is moving its reads to TanStack Query (#242). The search page uses it now. Other pages still load data in their Pinia stores until they move over.

- A read is a `useQuery` in a composable, such as `apps/web/composables/useSearchDirectory.ts`. Its `queryFn` calls `requestQueryData` in `packages/web-base/utils/queryClient.ts`, which sends the request through `graphQLClientRequestWithRetry` and passes vue-query's abort signal. A page that is gone cancels its requests.
- Build keys with `packages/web-base/utils/queryKeys.ts`. Do not write a key array in a component. A write invalidates the keys it changes.
- The defaults are in `createAppQueryClient`. A query is retried once, and only after a timeout, a dropped connection, or a 502/503/504. A mutation is never retried.
- Directory reads stay fresh for 5 minutes (`DIRECTORY_STALE_TIME_MS`). Every other read is stale at once, so moderation and booking always ask the server again.
- Sign-out clears the whole cache. Server data stays in memory. It is never written to `localStorage` or `sessionStorage`.
- Reads run in the browser only. A prerendered page ships its loading state, then loads.
- `nuxi generate` writes the directory it already fetched to `/_directory/search.json`, only when it got every page. /search puts that file in the query cache with the build's time, unless the API answered first, and the API answer replaces it. Results show without waiting for the API, and they still show when the API is down. Change the file's shape and you bump `SEARCH_DIRECTORY_SNAPSHOT_VERSION` in `packages/web-base/utils/searchDirectorySnapshot.ts`.
- A read on the API's public list (`PUBLIC_CACHEABLE_QUERY_FIELDS`) goes through `publicReadRequest()` in `packages/web-base/utils/graphql.ts`, or `publicRead: true` for `requestQueryData`. In the browser that is a GET with no token and no custom header, which CloudFront and the browser may cache for 60 seconds. A prerender keeps POST, so generated HTML is built from fresh data. Any other operation sent this way is refused by the API.

## Further Reading

Rules that the code follows live next to it in the monorepo:

- `AGENTS.md`: notes for contributors and coding agents across the whole repo
- `apps/server/docs/city-rules.md`: how search cities are named
- `apps/server/docs/places-storage.md`: what Google Places data may be stored
- `apps/server/docs/listing-claims.md`: how clinics and doctors prove who they are, and what is kept
- `apps/server/docs/booking-sms.md`: how booking texts are sent through SNS, and how to turn them on
