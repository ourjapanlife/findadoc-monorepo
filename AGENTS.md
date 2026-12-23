# Agent notes

These notes apply to the whole monorepo: the site, the API, the MCP server, and the shared packages. Paths are from the repository root.

## City vocabulary

`apps/server/docs/city-rules.md` is the frozen search-city decision. Follow it. Do not invent a second naming scheme in code, migrations, or issues.

- Tokyo: the search city is one of the 23 special wards. `Minato City` is Minato. Japanese keeps 区.
- Everywhere else: the search city is the municipality. A ward of a designated city rolls up to that city. Fukuoka's East Ward and Higashi Ward are both Fukuoka.
- A city is unique per prefecture. Tokyo Chuo (中央区), Osaka's Chuo ward, and Yamanashi's Chuo city (中央市) are different places.
- Prefecture keys come from `apps/server/utils/japanesePrefectures.ts`.
- A district (郡), a street, or an English/Japanese pair that names two different places stays unresolved. Do not guess. Osaka and Sakai both have Kita and Nishi, so a bare North Ward is not Osaka.

Alias lookup lives in `apps/server/src/vocabulary/`. Resolvers and services do not import it. The #1011 city backfill has run on production. Every facility with an address has a `city_id` for one official municipality, and no published row is a generic East, West, North, South, or Chuo Ward. An online facility has no address and keeps a null city. A facility that does not map to one municipality stays `UNVERIFIED_LOCATION`, and a confirmed facility's stored name and address are not rewritten. A district row uses the town named in the address line. The city table is #1009: every current municipality from the Address Base Registry, shaped by the rules above. Designated-city wards are not rows. Tokyo's 23 wards are. Refresh with `apps/server/utils/buildMunicipalityVocabulary.py` and match on `lg_code`. The alias map only returns a row that already exists.

## Affiliations

A society or collaboration is a row in `affiliations`, not a Postgres enum (#1029). The first row is the Intercultural Psychiatric Society of Japan. Japanese name, website, and logo stay empty until that society sends them.

`affiliation_memberships` attaches that row to one facility or one healthcare professional. Do not attach the existing directory in this change. Bulk CSV import and the profile-card mark are later tickets.

## Equality

Compare values with `===` and `!==`. Do not use `==` or `!=`. That includes `== null` and `!= null`. A missing value is `=== null` or `=== undefined`.

## Code style

ESLint is the style guide. Each app has its own `eslint.config.js` (`apps/server`, `apps/web`, `apps/mcp`); web apps and `packages/web-base` build theirs from `packages/web-base/eslint.shared.js`, and `.husky/pre-push` runs `turbo lint typecheck`. Run `pnpm lint` and `pnpm typecheck` before you push. Do not turn off a rule for a whole file, and do not loosen a config to get a change through. A one-line `eslint-disable-next-line <rule>` needs a reason on the same line or the line above.

- 4-space indent, LF, UTF-8, final newline (`.editorconfig`). CSS uses 2 spaces.
- Single quotes, no semicolons, no trailing commas, `1tbs` braces, `curly` on every block.
- Lines stay under 120 characters (130 in web).
- `const` by default, `let` only when reassigned, never `var`. Template literals, not string `+`. Arrow callbacks.
- No `console` in the API or the MCP server. Use `logger` from `apps/server/src/logger.ts`. Web may use `console.warn`, `console.error`, and `console.info`.
- No unused variables, no shadowed names, no leading or trailing `_` on names.
- Keep functions small enough to read. `complexity` fails at 40. Split well before that.

Names: `camelCase` for variables, functions, and files that export functions (`facilityService.ts`, `useConsent.ts`). `PascalCase` for types, enums, classes, and Vue components (`BreadcrumbNav.vue`). `SCREAMING_SNAKE_CASE` for module constants (`LIST_QUERY_MAX`). Database columns and tables are `snake_case`; GraphQL fields are `camelCase`. Map between them in the service or mapper, not in the resolver or the page.

## TypeScript

Every package extends `@findadoc/tsconfig/base.json` with `strict: true`. Do not weaken it per file.

- No `any`. Use `unknown` and narrow it. If a library forces `any`, disable `@typescript-eslint/no-explicit-any` on that line only.
- No `@ts-ignore`. Use `@ts-expect-error` with a reason, and only for a library typing bug.
- No non-null `!` on data from a request, the database, or an external API. Check it.
- Prefer `satisfies` over `as` when building a typed object. An `as` cast on external data needs a check first.
- Use `??` for defaults. `||` also replaces `0`, `''`, and `false`; use it only when that is what you mean.
- Server and MCP imports are ESM with a `.js` extension (`'./logger.js'`). Web imports use the `~/` alias, and the shared layer by package name (`'@findadoc/web-base/utils/graphql'`).
- Use `import type` for type-only imports.
- Fixed string sets are `as const` objects or string enums with a type guard, like `MEMBERSHIP_ROLE` and `isMembershipRole` in `apps/server/src/booking/access.ts`.
- Exported functions that are not obvious get a short `/** */` comment that says what they do and why. Keep comments short. They explain what the code does, how to use it, and the rule or decision behind it. They do not carry issue numbers or history: those belong in the commit and the pull request. GraphQL schema descriptions are not affected. Shorten an existing comment when you touch its file. Do not leave commented-out code or a commented-out import.

## API code

The request path is resolver → service → Kysely. Each layer has one job.

- **Resolvers** (`apps/server/src/resolvers.ts`) authorize, call one service, and turn its `Result` into a response with `convertErrorsToGqlErrors`. They do not query the database or hold business rules.
- **Services** (`apps/server/src/services/`) validate input, run queries, map rows to GraphQL types, and return `Result<T>` from `apps/server/src/result.ts`. A service catches its own errors, logs them, and returns `hasErrors: true` with an `ErrorCode` and an `httpStatus`. It does not throw to the resolver for an expected failure.
- **Validation** lives in `apps/server/src/validation/`. Validate every input at the API: ids, string lengths, emails, phone numbers, URLs, enums, and list limits. The web form checks are for the user; they are not a security boundary.
- Add a new `ErrorCode` instead of reusing one that means something else. The client reads the code, not the message.
- Use the shared helpers in `apps/server/utils/` and `@findadoc/utils` before writing another one.

## Security

Find a Doc holds patient booking requests, insurance documents, and health information. Treat that data as APPI special care-required data, even where the law calls it ordinary personal information. When a rule here and convenience disagree, follow the rule.

### Authorization

- Every resolver is wrapped in `withScope`, `withAnyScope`, `withAuthenticatedScope`, `withAuthenticatedUser`, or `withClinicScope` from `apps/server/src/auth.ts` and `apps/server/src/booking/facilityRoles.ts`. A new resolver without one is a bug. `apps/server/__tests__/resolverScopes.test.ts` checks this; add the new resolver there.
- Pick the narrowest scope. A new scope goes in the `Scope` enum and in `roleScopes` for each role that needs it. Production strips write scopes from anyone who is not Admin or Moderator. Keep that.
- A scope says what kind of thing a user may do. It does not say which clinic. Booking services check the facility through `apps/server/src/booking/access.ts` on every call (see Booking above).
- Roles come from verified JWT claims or from `clinic_memberships`. Never from a request argument, a header, or a cookie the client sets.
- `TEST_ENABLED=true` skips auth. It is set only in CI and local tests. Never set it in a deployed environment, and never add another bypass.

### Data access

- Build every query with Kysely. Values go in as bound parameters. Do not use `sql.raw` or `sql.lit` with anything a user can influence, and do not build SQL with string templates. A dynamic column or order name goes through an allowlist, like `apps/server/src/search/orderColumn.ts`.
- Select only the rows the caller may see. Filter by facility or owner in the query, not after the query in JavaScript.
- A list query always has a limit. Use the caps in `apps/server/utils/requestedFields.ts` and `apps/server/src/search/listQuery.ts`.
- A status change that two people can make at once is a compare-and-set on the current value (`.where('status', '=', current)`), not a read then a write.
- The API logs in as `findadoc_api`, which can read and write rows but cannot change the schema. Do not grant it more.

### Personal and health data

- Do not log personal data. That includes names, emails, phone numbers, dates of birth, addresses, free-text answers, file names, object keys, booking tokens, and access tokens. Log ids that are not secret, counts, and error codes. `apps/server/docs/booking-retention.md` shows the pattern.
- Do not log a whole input object, a whole row, a request body, or an `error` whose message can repeat the input. Log the error code and the field name. `errorLogFields(error)` in `apps/server/src/logger.ts` gives the safe fields; do not interpolate `${error}`.
- Sentry stays at `sendDefaultPii: false`. Do not attach user data to Sentry scopes or breadcrumbs.
- Do not send personal data to analytics (Umami, Google tags). Event properties are fixed labels, not user input.
- Collect only the fields the clinic needs. Never ask for a My Number or its card (`booking-retention.md`).
- Every new kind of stored personal data needs a retention rule and a purge path before it ships. Uploads carry `sensitivity` and `retain_until`.
- Health data is sent to a clinic only after explicit consent, and the time of consent is stored (`health_data_consented_at`).
- Booking emails, links, and pages never put personal data in a URL. A manage link carries an unguessable token, not an id.
- Do not copy production data to a laptop, a fixture, a seed, a test, an issue, or a pull request. Use the fake data in `apps/server/src/fakeData/` and the seed.

### Secrets and configuration

- Secrets come from environment variables. A new API setting is a function in `apps/server/utils/environmentVariables.ts`. Do not add a new `process.env` read elsewhere. The Lambda entry points and `booking/retention.ts` are the existing exceptions.
- Never commit a secret, a token, a private key, or a real `.env`. The committed `.env.dev`, `.env.prod`, `.env.sample`, and `.env.example` hold only non-secret values and commented-out names.
- Do not put a secret in `runtimeConfig.public` or any `NUXT_PUBLIC_*` value. Everything there ships to the browser.
- A client API key (Maps) is restricted by referrer in its console. A server key (Places) stays on the server.

### Web and HTTP

- Do not use `v-html` or set `innerHTML` with data from the API or the user. Render text with `{{ }}`. JSON-LD goes through `serializeJsonLd` in `apps/web/utils/structuredData.ts`, which escapes `<`.
- A stored URL (clinic website, Maps) is parsed with `new URL()` and must be `https:` before it is saved or rendered as a link (`packages/web-base/utils/formValidations.ts`). Never render a `javascript:` or `data:` URL. External links that open a new tab use `rel="noopener noreferrer"`.
- CORS origins are the allowlist in `apps/server/src/apiCors.ts`. Do not add a wildcard or reflect the request origin.
- Signed-out endpoints that write or send email are rate-limited, like `apps/server/src/booking/rateLimits.ts`. A new one gets a budget too.
- Upload URLs are short-lived and scoped to one object key. Check file type and size on the server.
- Tokens stay in memory on production (see Auth above). Do not put tokens or personal data in `localStorage`, `sessionStorage`, or a cookie. `localStorage` holds UI preferences and the local-only cases already named.

### Dependencies

- Add a dependency only when it does something we should not write ourselves. Prefer one that is maintained and widely used. Pin through `pnpm-lock.yaml`; Renovate updates it.
- Do not add a package that runs install scripts, fetches code at runtime, or loads a script from a CDN without review.
- GitHub workflows set read-only `permissions` at the top. A job that needs more names exactly what it needs.

## Database migrations

- A migration is a new file in `apps/server/supabase/migrations` named `YYYYMMDDHHMMSS_short_description.sql`. Never edit a migration that has merged. Fix it with a new one.
- Start the file with a comment that says what changes and why, with the issue number.
- Make it safe to run once on production data: add columns as nullable or with a default, backfill in a separate step, then add the constraint.
- Add a foreign key, a `CHECK`, or `NOT NULL` where the data has a rule. The database is the last check.
- After a schema change, update `apps/server/src/typeDefs/kyselyTypes.ts` and the seed (`apps/server/scripts/seed/`), then run `pnpm db:reset` and `pnpm db:seed`.
- A data backfill is a script in `apps/server/utils/` with dry-run as the default, built on `apps/server/utils/scriptDatabase.ts` (see `.claude/skills/production-database/SKILL.md`). Delete it once it has run on production.

## Production data access

`pnpm db:prod` is the only way to reach production from a laptop. Follow `.claude/skills/production-database/SKILL.md`, which is plain Markdown and applies to any assistant. The people's guide is `apps/docs/docs/development/production-database.md`.

- It tunnels through `FindadocOperatorAccess` (`infra/lib/operatorAccessStack.ts`) and signs in with a 15-minute IAM token. Do not read `findadoc/database/master` or connect as `postgres`.
- `findadoc_readonly` is the default. `--role operator` is for a backfill write the user approved after seeing the dry-run.
- A data change is a backfill script, never ad hoc SQL. Scripts connect through `apps/server/utils/scriptDatabase.ts`, which refuses a remote host outside `pnpm db:prod` and a production write without `--confirm-production`.
- Both roles are closed to booking, upload, appointment, membership, user, audit, and legacy `Reservation` tables (`20261107090000_rds_operator_roles.sql`, `20261107100000_rds_operator_row_policies.sql`). There are no default privileges: a new table is closed to them until its migration grants it and, when RLS is on, adds `findadoc_readonly_select` and `findadoc_operator_all` policies next to `findadoc_api_all`. Grant a new directory table. Do not grant personal data.

## Web code

- Components use `<script setup lang="ts">` and `defineProps<{ ... }>()`. Template first, then script, then any scoped style.
- Shared state goes in a Pinia store in `apps/web/stores/` named `<thing>Store.ts`. Reusable logic goes in a composable in `apps/web/composables/` named `use<Thing>.ts`. Plain functions go in `apps/web/utils/`.
- Every user-facing string uses `t()` with a key in `apps/web/i18n/locales/en.json`, and every locale gets the key (see Locale files above). No hard-coded English in a template.
- Code every web app needs lives in the Nuxt layer `packages/web-base`, which `apps/web` extends: the theme, fonts, i18n setup and shared messages, the GraphQL client, vue-query, Sentry, toasts, the confirmation dialog and the unsaved-changes guard (`useUnsavedChanges`), SVG icons (`nuxt-svgo`), and the directory helpers the site and the admin app both use (locale paths, the cached search directory, language, place, specialty, opening-hours, and payment labels). Sign-in, analytics, and consent stay in each app; the GraphQL client gets a token only from a provider the app registers (`setAuthTokenProvider`). Layer code never imports an app file.
- Style with Tailwind classes and the theme tokens in `packages/web-base/assets/css/tailwind.css`. ESLint enforces class order and names. Do not add a hex color in a component.
- Accessibility is required. Interactive elements are `<button>` or `<a>`, not a clickable `<div>`. Images have `alt`. Inputs have a label. Clickable things work from the keyboard. Fix `vuejs-accessibility` warnings in code you touch.
- Add `data-testid` to anything a Playwright spec selects.
- GraphQL calls go through `packages/web-base/utils/graphql.ts` and the selections in `graphqlSelection.ts` (see GraphQL types above).

## Admin app

`apps/admin` is `admin.findadoc.jp`, the app moderators and admins sign in to (#422). It is a static Nuxt SPA on `packages/web-base` with its own Amplify app (`FindadocAdmin`) and workflow (`admin.yml`). It signs in with the site's Auth0 application until Cognito (#215). It is English and Japanese only. The session gate renders no page until `currentUserAccess` shows a moderation or admin scope, and the menu comes from effective scopes (`apps/admin/utils/adminAccess.ts`); the API stays the real check. Every page is `noindex`, and no analytics loads. The CSP allows scripts from its own origin only: do not add an inline script or an import map, and do not loosen `ADMIN_CONTENT_SECURITY_POLICY` to get one through. Moderation runs here on real routes (`/submissions/{id}`, `/facilities/new`; `apps/admin/utils/moderationRoutes.ts`), and clinic accounts are set up here too (`/clinics/{facilityId}`: members, interpretation, and SMS); the clinic's own dashboard is in the clinics app, where the owner's Team tab invites staff only. Moderation lives only here: the site has no My page and no moderation code (#423). The inline-script build step is `packages/web-base/nuxt/externalInlineScripts.ts`, shared with the clinics app. Its unit tests are in `apps/admin/tests/vitest/` (a Nuxt environment, `vitest.nuxt.config.ts`) and its Playwright specs in `apps/admin/tests/e2e/`. Those specs sign in through testing mode, where the e2e build reads the Auth0 test user's token from the `auth_token` cookie (`apps/admin/utils/testingMode.ts`); only the e2e workflow sets `NUXT_IS_TESTING_MODE`, and a test fails if `admin.yml` ever does.

## Clinics app

`apps/clinics` is `clinics.findadoc.jp`, Find a Doc for Clinics, the app clinic owners and staff sign in to for their dashboard (#258). It is built like the admin app: a static Nuxt SPA on `packages/web-base` with its own Amplify app (`FindadocClinics`), workflow (`clinics.yml`), and CSP (`CLINICS_CONTENT_SECURITY_POLICY` in `infra/lib/clinicsStack.ts`, scripts from its own origin only). `components/ClinicsSession.vue` renders no page until Auth0 has a session, so pages do not check sign-in themselves; the API decides which clinics an account sees. Paths are `/` (the clinic picker) and `/{facilityId}` (one clinic's dashboard), with no locale; the language comes from the browser and the `findadoc_clinics_locale` cookie, in every site language. Clinic logos are site files, loaded from `https://www.findadoc.jp` (`apps/clinics/utils/clinicLogo.ts`). Booking emails link here (`clinicDashboardUrl` in `apps/server/src/booking/links.ts`), and the site's old `/clinic-dashboard/*` URLs 301 here (`siteRules` in `infra/lib/webStack.ts`, `apps/web/public/_redirects`). Its unit tests are in `apps/clinics/tests/`, and its Playwright specs in `apps/clinics/tests/e2e/` book as a patient in the book app (`E2E_BOOK_URL`) and manage the booking as an owner. Only the e2e workflow sets `NUXT_IS_TESTING_MODE`. Billing will be an owner-only page per clinic in this app, not another app.

The site (`apps/web`) signs nobody in and has no Auth0 code. Do not add sign-in, an account menu, or a signed-in page to it: moderation goes in the admin app and clinic work in the clinics app.

## Book app

`apps/book` is `book.findadoc.jp`, where a patient books a clinic visit and manages it (#476). Nobody signs in. It is a static Nuxt SPA on `packages/web-base` with its own Amplify app (`FindadocBook`), workflow (`book.yml`), and CSP (`BOOK_CONTENT_SECURITY_POLICY` in `infra/lib/bookStack.ts`, scripts from its own origin only). Paths are `/{facilityId}` (the Book page) and `/manage#{token}` (the patient's link), with the site's locale prefixes: English has none, and there is no locale cookie. `/` goes to the site. The Book page sits behind the clinic preview cookie while `CLINIC_LANDING_MODE` (`packages/web-base/utils/clinicPreview.ts`) is `preview`; the manage link is never gated. The cookie is per host, so a link into the app carries `?preview=1` while in preview. Build Book URLs with `bookPageUrl` in `packages/web-base/utils/booking/bookUrl.ts`, and the API's manage link with `patientBookingUrl` (`BOOK_URL` off production). Links back to the site (privacy, terms, the clinic page, logos) are absolute site URLs (`apps/book/utils/siteLinks.ts`). Every page is `noindex`, and no analytics loads. The site's old `/book/*` paths 301 here with their locale (`siteRules` in `infra/lib/webStack.ts`, `apps/web/public/_redirects`); #477 removes them. Its unit tests are in `apps/book/tests/vitest/` and its Playwright specs in `apps/book/tests/e2e/`; the clinic-hostname spec also needs the site's e2e server (`E2E_SITE_URL`).

## MCP server

The MCP server is a public read-only client of the public API. Keep it that way.

- GraphQL queries live in `apps/mcp/src/core/`. Tools in `src/tools/` and REST routes in `src/rest.ts` call `core/`; they do not hold a query.
- Every tool input is a `zod` schema with limits on strings and lists.
- It sends no auth token and exposes no booking, submission, moderation, or user data.

## Tests

- New behavior gets a test. A bug fix gets a test that fails without the fix.
- API tests are Vitest in `apps/server/__tests__/<subject>.test.ts`. Web unit tests are in `apps/web/tests/vitest/`. Browser tests are Playwright in `apps/web/tests/e2e/<page>.spec.ts`, moderation's are in `apps/admin/tests/e2e/`, and booking's are in `apps/book/tests/e2e/`. MCP tests mirror `apps/mcp/src/` under `apps/mcp/tests/`.
- Test the rule, not the implementation: `describe` the subject, and name each `it` by what should happen (`'refuses other countries in production mode'`).
- Authorization changes need a test for the user who is allowed and for the user who is not.
- Tests use fake data. No real names, emails, phone numbers, or clinic patients.
- Values a test does not check come from faker: names, emails, ids, free text, and dates whose exact value does not matter. Use the shared builders first: `apps/server/src/fakeData/`, `fakePatient()` and `patientAnswers()` in `apps/server/__tests__/fixtures/fakePatient.ts`, and the Maps helpers in `fixtures/fakeMaps.ts`. Override only the fields the test is about.
- When a test checks a generated value, keep it in a variable and build the expected result from that variable. A leak check looks for the values the test stored, not a copied list.
- Keep a value hand-written when it is the point of the test, and add a short comment only when the reason is not obvious:
    - the input is the case: phone formats, a bad email, a length at its limit, a malformed URL or id;
    - the expected output is fixed text that randomness would make unreadable: email copy, CSV and Excel output, a formatted fee;
    - a date pins calendar or retention behavior: a weekday, a Japan-time edge, a day count;
    - it must match the seed or a named fixture, such as the showcase clinic id;
    - roles, scopes, statuses, and enum values. They are the rules under test, not data.
- Do not seed faker globally, and do not add faker to a test that has no such values. If random data breaks a test, the test had a hidden assumption: fix the assumption, never loosen the assertion. Two values that must differ are generated separately; two that must be equal come from one variable.
- `@findadoc/web` and `@findadoc/mcp` do not depend on faker. Their tests keep small hand-written fixtures until a change adds it there.
- Do not skip, delete, or loosen a test to make CI green. Fix the code or explain in the pull request why the test was wrong.

## Pull request checklist

Before a change is done:

1. `pnpm lint`, `pnpm typecheck`, and the tests for the packages you changed pass.
2. Schema change: `pnpm generate` and `packages/graphql/src/index.ts` committed.
3. Migration: new file only, types and seed updated.
4. New resolver: scope wrapper and a `resolverScopes` test.
5. New personal data: validation, retention, no logging, and a note in the pull request.
6. New user-facing text: every locale.
7. Contributor-facing change: `apps/docs` in English and Japanese.
8. Title and commits follow Conventional Commits, with a scope when one fits (`fix(booking): ...`).

## Languages

`apps/server/src/languages/publishedLocales.ts` is the search-facet allowlist (#1015). Spreadsheet codes map through `apps/server/src/vocabulary/languageMap.ts`. Services do not import that map.

`facilities.supported_languages` is language support with no named professional. Do not create a healthcare professional to hold a hospital-level language. A language-only search matches that list or one professional who speaks every requested language. A specialty filter still requires the same professional to match both. Existing `spoken_languages` stay on the professional, including `en_US` and `ja_JP`. A Locale that is not on the allowlist is not a facet. `/search` follows the same rule in the browser (`filterDirectory` in `packages/web-base/utils/searchDirectory.ts`): a facility with no listed doctor is still a result, and the clinic page and search card show its own languages (#21). Language hub pages (`/osaka/chinese-cn-speaking`) follow it too (`apps/web/utils/facetIndex.ts`): a clinic whose own list has the language is on the page, with no doctor beside it unless one speaks it, and counts as one result toward the three a page needs. The clinic page links those language pages. A language × specialty page still needs one professional who matches both.

## Institutions list

The #21 multilingual institutions import has run on production, and its scripts are deleted. `apps/server/docs/institution-import.md` records what it did. Every row is staged in `institution_import_rows`, which stays as the record of where each facility came from. Red rows were skipped, a match filled empty fields only, and a new facility is `UNVERIFIED` with one Places id. The import wrote no professional, payment, or insurance. Rows with outcome `needs_review` wait for a moderator. Do not bring the scripts back to re-run it; a new list is a new import.

The #21 map pins backfill has also run on production, and its script is deleted. Every in-person facility has a pin, and `facilities_pin_required` is validated. The pins came from the Ministry of Health open data and GSI's address search, never from Places, and imported facilities credit both (`facility-source-credit`, `facility-pin-credit`). 116 of them are best guesses, and a moderator corrects those on the edit form.

## Licenses

A professional has one primary clinical license. PhD, MPH, and DSc are additional credentials. DVM, EdD, and DSW stay in the enum and stay hidden from the moderation picker.

The #1014 license backfill has run on production. `degrees` keeps the submitted list. MD+DO is `NEEDS_REVIEW` with recommendation `MD`. DDS+DMD is `NEEDS_REVIEW` with recommendation `one_dental_license`. A row with `license_review = CONFIRMED`, or one that already has `primary_license`, keeps it (`licenseColumnsForDegrees` in `apps/server/src/licenses/professionalLicense.ts`). A new professional is not given a license. The moderator chooses one.

Every professional has a primary license. Create, update, and approval refuse a professional without one (`PRIMARY_LICENSE_REQUIRED`), and the edit form has no "keep both" choice. The primary license backfill has run on production, and its script is deleted. It gave MD to MD+DO and otherwise the clinical license listed first, and it left no row for a moderator. A moderator corrects a listed-first guess on the edit form. A `CHECK` on `primary_license` is the next step.

## Specialties

`ENT_SPECIALIST` and `OTOLARYNGOLOGY` are the same department (耳鼻咽喉科). `OTOLARYNGOLOGY` stays, and `ENT_SPECIALIST` stays in the enum and is hidden from pickers (`HIDDEN_SPECIALTIES` in `packages/utils/src/specialties.ts`). The #277 backfill has run on production, and its script is deleted. No professional holds `ENT_SPECIALIST`. Do not store it again.

## Professional names

A professional has two names: romaji (`en_US`) and Japanese (`ja_JP`), and no other locale (#282). `apps/server/docs/professional-names.md` is the rule. Only the romaji name has a middle name. A non-Japanese name is written in katakana. Creating, updating, and approving need both names; a submission draft may hold one. The #282 name backfill has run on production, and `hps_names_two_locales` enforces the two names in the database. Pages show the name for the page's language with no fallback to the other one: Japanese on a Japanese page, romaji everywhere else. `hps.name_review = NEEDS_REVIEW` is the moderator queue for a name to check. Do not guess a reading for kanji, and do not add a name dictionary dependency for it.

## Insurance

Japanese public health insurance is one fact on the facility (#18): `facilities.japanese_insurance` is `ACCEPTED`, `NOT_ACCEPTED`, or null for unknown. Every facility starts unknown, including the ones that existed before the migration. Do not backfill `ACCEPTED`: private-only clinics exist. The moderation form has three choices: unknown, takes it, and does not take it (self-pay only). A self-pay-only answer may carry an optional source note in `japanese_insurance_source`: a link, or a call. The service drops the note for any other answer. The note is internal: the `Facility.japaneseInsuranceSource` resolver returns null unless the user can edit facilities. Readers see the answer as one neutral pill (`JapaneseInsuranceNote`): takes it, or self-pay with a link to `/insurance`. An unknown shows nothing, and the source note is never shown to readers. The `/search` insurance filter (#336) has Any, takes it, and self-pay only; an unknown matches neither answer. Clinic and doctor pages are prerendered, so they re-read the answer in the browser after load (`useLiveFacility`, which also re-reads `verificationStatus` for the correction prompt). Do not store insurance on a professional, and do not bring back `UNINSURED`, international, or travel insurance as codes. Self-pay and overseas claims are explained on `/insurance`.

`/insurance` is an indexable marketing page in every locale: prerendered, in the sitemap with hreflang, linked from the footer and menu. `apps/web/public/insurance.md` is its plain-text twin, listed in `llms.txt`. Production serves static files, so the twin is reached at its `.md` URL, not by `Accept: text/markdown`. An English edit to `insurancePage` changes `insurance.md` in the same change; `agentReadiness.spec.ts` fails otherwise. The page is general information, not medical or insurance advice, and not an advertisement for a clinic. Keep the disclaimer, write the text in our own words, and link the ministry pages instead of copying them. The copay shares and the December 1, 2025 card change go stale: check them against the linked ministry pages once a year.

Guides (#373) are built the same way: `pages/guides/[slug].vue`, with the text in `apps/web/utils/guideContent.ts`. A guide ships only when it has a review (a named doctor or pharmacist and a `lastReviewed` date, shown on the page and in `MedicalWebPage` JSON-LD) and a body in every `HUB_PRERENDER_LOCALE_CODES` locale (`publishedGuides`). A draft is not generated, listed, or linked. A published guide gets `public/guides/{slug}.md`, a line in `llms.txt`, and the sitemap in the hub locales; `agentReadiness.spec.ts` fails if the twin or the `llms.txt` line is missing. Do not publish a guide whose reviewer is made up or left out.

The #18 insurance backfill has run on production, and `20261108120000_drop_hps_accepted_insurance.sql` drops the old per-professional codes. Do not bring back a professional insurance column.

## Payment

Payment is `facilities.payment_options` (#20). An empty list is unknown, not cash only, and readers see nothing. A moderator fills it only from the clinic's site or a call. Types are `CASH`, `CREDIT_CARD`, `DEBIT_CARD`, `ELECTRONIC_MONEY`, and `QR_CODE`, each at most once. Brands come from the controlled list in `packages/utils/src/paymentOptions.ts`, filed under the type that names them: Suica and PASMO are `IC`. The API refuses anything else, and the mapper drops a legacy entry instead of showing it. `/search` filters on payment types only, never brands (#336): a clinic that takes any picked type matches, and an empty list matches no payment filter. Insurance is not a payment type (see Insurance).

## Care services

A service a clinic offers that is not a department, such as STI testing, PrEP, contraception, abortion, or gender-affirming care, is `facilities.care_services` (#430), from the controlled list in `packages/utils/src/careServices.ts`. It is never a `Specialty` and never stored on a professional. An empty list is unknown, and readers see nothing. A moderator records a service only from the clinic's site or a call; abortion only when the clinic names a 母体保護法指定医. Each service counts toward one or more care areas (`CARE_SERVICE_AREAS`): sexual & reproductive health and LGBTQ+ care are service-only areas, and contraception and abortion also count toward women's health. On `/search` a care area matches a facility with a doctor in one of its specialties or a listed service, and the second step offers both, as "Doctor specialties" and "Clinic services". The picker asks for care ("What care are you looking for?"), not a specialty. A care area or service that no clinic in the current search has is not offered, so a new area stays out of sight until a moderator records it. The URL carries fixed words (`service=prep`), and analytics records only that a care filter is set, never which one. "LGBTQ+ care" means named services, not a friendliness badge.

## Search filters

`/search` keeps every filter in one sticky top sheet (#336), closed on arrival on every screen, with the filters in force shown as chips under the bar. Its "More filters" are in `packages/web-base/utils/searchMoreFilters.ts`: the doctor's type (doctor or dentist, from `primary_license`, or from the degrees while none is picked) and gender, and the clinic's insurance and payment. Each starts at Any and matches only a fact on record. Gender `UNKNOWN` and `UNSPECIFIED` match neither gender, and the UI never shows those doctors as the other one. Doctor filters narrow the doctors; insurance and payment narrow the clinics and leave their doctors alone. Inside a facility nobody is hidden: matches move to the top with a "Matches" tag and the rest are dimmed. The URL carries fixed words only (`type=doctor&gender=female&insurance=self-pay&payment=cash,credit-card`). The filter runs in the browser; the API and the MCP server do not have it yet.

The `/search` sheet and the homepage card ask for care two ways (#431): Choose from a list, or Type what you need. Typing matches symptoms (#432), care areas, specialties, and services by their labels, the Japanese department names, and the search aliases in `packages/utils` (`SYMPTOMS`, `SPECIALTY_SEARCH_ALIASES`, `SPECIALTY_CATEGORY_SEARCH_ALIASES`, `CARE_SERVICE_SEARCH_ALIASES`), and clinics by name, all in the browser (`apps/web/utils/careSearch.ts`, `searchTextMatch.ts`). It forgives width, case, a typo or two, and words around a name ("I have a fevr"). It suggests only care the results offer. A symptom lists the departments that usually see it; an emergency symptom shows the 119 / #7119 notice before any suggestion. Thoughts of suicide or self-harm show the crisis notice instead: 119 if in danger now, TELL Lifeline's number and page, and Inochi no Denwa's number (`apps/web/utils/crisisLines.ts`), never their hours. Inochi no Denwa's terms ask a site to contact it before linking, so its site is not linked until it agrees. Each locale adds the words its readers type under `symptomSearchWords.*`, on top of the shared English and Japanese aliases. Picking care sets the same filter as the lists; picking a clinic opens its page. The typed text never leaves the page: no request, no URL, no analytics, and the box has no form name. `Care search picked` records only the kind of suggestion. An alias or a symptom is search help, never a reason to file a professional or a facility under that care, and never advice. The symptom list ships without a doctor's sign-off and improves from feedback. A change keeps the emergency and crisis entries and adds a test for what it fixes.

`/search` is prerendered in every locale for its head (title, description, `lang`, canonical, hreflang); its filters and results render in the browser only (`<ClientOnly>`), so the static HTML never shows an empty list. Filtered `/search` URLs are `noindex`, the more filters included, and their canonical is bare `/search`. The one filter with its own indexable page is gender (#344): `/tokyo/female-doctors` and `/tokyo/male-doctors` are facets like `/tokyo/dentistry`, built in `apps/web/utils/facetIndex.ts` with the same three-professional rule, and only a gender on record counts. The prefecture hub lists them under "Doctors by gender", and the homepage "Popular searches" row links the ones generate built (`homePopularLinks`). Doctor type, insurance, and payment get no page: a doctor or dentist page would copy the prefecture hub and `/tokyo/dentistry`, and insurance and payment are clinic facts too sparse to fill one.

## Professional gender

A professional's gender is `FEMALE`, `MALE`, `UNSPECIFIED`, or `UNKNOWN` (#224). The #319 gender backfill has run on production, and its script is deleted. It set a gender only from the MHLW license search or the clinic's own page, and only on a row that was still `UNKNOWN`. A new gender is a moderator's answer from a stated source. Never guess one from a name or a photo.

## Opening hours and visitor note

Opening hours are `facilities.opening_hours` (#294): `{ day, opens, closes }` blocks in Japan time, `HH:MM` on a 24-hour clock, with closing up to `24:00`. The day is Monday–Sunday or `PUBLIC_HOLIDAY`. A day can have up to four blocks, and blocks on one day do not overlap. The rules live in `packages/utils/src/openingHours.ts`, and the API and the moderation form both use them. An empty list is unknown, and readers see nothing. Once any block is known, a day with no block is closed. A moderator fills hours only from the clinic's site or a call, never from Places (see Places). Hours are structured so every locale renders them from its own day names; do not store hours as free text. Clinic pages, doctor-page clinic cards, and result cards also show one line for today in Japan time (`OpeningToday`), and the clinic page marks today's row. Today is read in the browser after load (`useJapanToday`), because the pages are prerendered. On a Japanese public holiday (`isJapanesePublicHoliday` in `packages/utils`) the public-holiday row applies.

The visitor note is `additional_info_en` and `additional_info_ja`, at most 1000 characters each. The moderator writes both, the API takes both or neither (`ADDITIONAL_INFO_BOTH_LANGUAGES`), and the database enforces it. Japanese readers see the Japanese note, and every other locale sees the English one. There is no machine translation. Render the note with `{{ }}` and its `lang`.

`supportedLanguages` on the clinic page carries a caveat: the clinic says it supports these languages, and not every doctor may speak them. Keep that caveat wherever clinic-level languages are shown on their own.

## Places

`apps/server/docs/places-storage.md` is the storage rule. Follow it. Do not open a Places write path that contradicts it.

- Store `place_id`. Refresh it if it is older than 12 months.
- A facility that is not online has a `google_place_id` (#228). `facilities_place_id_required` enforces it; services return `PLACE_ID_REQUIRED` first. Seeds and fake data use a fake `ChIJFake…` or `ChIJFindadocSeed…` id.
- Places latitude and longitude last at most 30 days, then delete or refresh.
- Do not store a Places display name, formatted address, phone, website, hours, photos, or reviews as directory data.
- The Maps URL enrichment path is gone (#1008). Do not copy a Places payload into a submission. The picker is #1012. The facility resolver is #1013.

## Directory HTML

Clinic and doctor pages are generated for English and Japanese only (`DIRECTORY_PRERENDER_LOCALE_CODES` in `packages/web-base/utils/localePath.ts`). Their content is directory data held in those two languages, so another locale would be a near-copy. Hub and facet pages are translated template text and generate for `HUB_PRERENDER_LOCALE_CODES`, a wider list. Add a locale there one at a time, when search demand shows it, not all at once. `directoryLocaleCodesForPath` in `apps/web/utils/directoryLocales.ts` picks the list for a path; generate, hreflang, `noindex`, and the sitemap all go through it. Internal links do too: build them with `useLocaleLink` (`linkPathInLocale`), so a Japanese page links Japanese pages and falls back to English only where the target is not published in that locale. Hub titles come from the translated heading. `packages/web-base/utils/hubLabels.ts` names places and facets on hub pages: kanji place names for Japanese and Chinese, romaji for the rest; specialties from the `specialties` messages, except English, which keeps the field name ("Dentistry"). Facet titles are written the way people search, in every locale (#364): "English-Speaking Doctors and Clinics in Tokyo", "Dentistry in Tokyo: Clinics with Multilingual Doctors". Change the `hubPage.*Heading` keys in every locale together. A language × specialty facet (#366) nests the specialty under the language (`/tokyo/english-speaking/dentistry`) and needs three professionals who each speak the language and practise the specialty. Japanese makes no combination. It is the only three-segment hub path (`isGeographyHubRoute`), served by `pages/[prefecture]/[city]/[[specialty]].vue`. Marketing pages still generate for every locale. Terms (`termsPage`) and privacy (`privacyPage`) are translated like any marketing page; legal text changes in every locale together. A directory URL in a locale outside its list is not generated, so production answers it with the 404 page (a hosting rewrite for it would also catch generated pages). Reached in the browser it stays `noindex`, and it stays out of hreflang and the sitemap. Do not add a `/ja-JP/*` rewrite. Unknown Japanese clinics stay a real 404.

The generate-time directory and city list are bundled modules (`#clinic-directory`, `#doctor-directory`, `#prerender-cities`). Do not put them in `runtimeConfig`: Nitro deep-copies runtime config for every prerendered route. Production fetches the directory once (`prerender:directory`) and prerenders it in shards from that file (`NUXT_PRERENDER_SHARD`, `apps/web/utils/prerenderShard.ts`), all with one `NUXT_BUILD_ID`. Shard 0 alone renders the pages every build has and writes the once-only files.

Moderation forms that already have saved data open in preview. Create forms stay editable. An approved submission is read-only: the API refuses any change to it (`SUBMISSION_ALREADY_APPROVED`), and its page links to the clinic and doctor that approval published (`Submission.healthcareProfessionalId`). Moderation free-text fields grow to show all of their text in preview and in edit (`vAutoGrow`). The public "Add a doctor" form names the doctor's facility with one of ours (`facilityId`) or, when it is not listed, a Maps link; one of the two is required. An online-only clinic is named instead by its https website alone (`onlineClinicWebsite`), after the visitor confirms it is run from Japan and sees patients in Japan. The API stores it as a draft facility marked online with that website, and the moderator checks that it is run from Japan before approving. An online facility has no city, so it stays `UNVERIFIED_LOCATION` until a moderator confirms it. The API confirms it only with an https website and both names (`resolveOnlineFacilityStatus`, `ONLINE_WEBSITE_REQUIRED`), after the moderator has checked on that website that it is run from Japan and sees patients in Japan. An in-person facility still needs a city to be confirmed, and `facilities_confirmed_requires_city` holds both rules. The name Places gives that link shows in the preview only and is not stored. The facility search filters the cached `/search` directory in the browser (`useSearchDirectoryQuery`, loaded on the first search), so typing sends no request. A Maps link that matches a clinic disables Submit on the public form until the visitor picks that clinic. The same match is a warning in moderation, and update, approve, and create stay available. On a listing, the professional's first linked facility is `submissions.facilities_id`, and approval links the new professional to it instead of creating a facility. The moderation form says so when a facility is linked, and it does not save the hidden new-facility name then (`apps/web/utils/moderationSubmissionFacility.ts`).

## Hidden facilities

A moderator hides a facility that is not ready for the public, such as a clinic testing booking (`hideFacility`, `facilities.hidden_at`). Hidden is not archived, and a facility is never both (`facilities_archived_or_hidden`): hiding an archived facility is refused, and archiving a hidden one unhides it in the same write, so unarchiving brings it back listed. Public directory reads leave a hidden facility out: search, counts, the clinic page, hubs and city lists, the sitemap and prerender, the MCP server, Maps-link matches, corrections, and doctor pages' clinic links. Moderators see it with a Hidden badge. Booking does not read `hidden_at`, so the booking link and clinic site keep working; an archived facility takes no bookings. A new public facility read filters `hidden_at` next to `archived_at`. Later states (temporarily closed and so on) are a separate change.

## Deleting a professional

Archive is how a moderator takes a professional down: it hides them and keeps the record. Permanent deletion (`deleteHealthcareProfessional`, `apps/server/src/services/professionalDeletionService.ts`) is for a person's request to erase their data (APPI Art. 35). Only the Admin role holds `purge:healthcareprofessionals`: `getEffectiveScopes` drops it for every other role, even when a token names it. Keep it that way. It removes the `hps` row and, by cascade, its links, schedules, account, change requests, and the submissions that name it; it deletes the clinic site doctor rows linked to it, and replaces earlier audit values for the professional and those submissions with their id, including submissions deleted before. A submission that lists the professional next to another one (`facility_partial.healthcareProfessionalIds`) stays, without that id, the submitted name, the draft, and the notes. Bookings stay without the practitioner, and an upcoming one refuses the delete (`PROFESSIONAL_HAS_UPCOMING_BOOKINGS`). A new table that keeps a professional's details must cascade, or the service must clear it. There is no permanent delete for facilities.

## Clinic hostnames

A clinic hostname (`{slug}.findadoc.jp`) is the clinic, not a second copy of Find a Doc. It does not answer on Find a Doc's paths. It serves the clinic's own page (`/`, under a locale prefix), `/book` sends the visitor on to the book app, and any other page path goes back to the clinic's `/` (`clinicHostLandingTarget` in `apps/web/utils/clinicLanding.ts`). Links that leave the clinic for Find a Doc (the credit, privacy, the dashboard) are absolute Find a Doc URLs, and Book is an absolute book app URL, never a path on the clinic host. If a clinic gets more pages later, they live under that clinic's hostname and its own paths, not ours.

Static files are the gap. Amplify serves the same `public/` files on every `*.findadoc.jp` name, and Nuxt serves `public/` before its middleware runs, so `{slug}.findadoc.jp/insurance.md` or `/llms.txt` still returns Find a Doc's file. Do not try to fix that in Nuxt middleware. It needs a host rule at the hosting layer that sends Find a Doc's documents (`*.md`, `/llms.txt`, `/openapi.json`, `/graphql.json`) on a clinic host to `https://www.findadoc.jp` and leaves assets alone.

## Auth

The admin and clinics apps sign in with Auth0; the site does not. Their Auth0 clients keep the cache in memory on the deployed origin. A reload there restores the session through the iframe on `findadoc.jp.auth0.com`. That cookie is third-party on localhost, so the browser blocks it and a local reload logs the user out. `auth0CacheLocation` in each app's `utils/auth0Config.ts` uses localStorage only for localhost and `127.0.0.1`. Do not use localStorage for the production origin. A refresh token is not requested. After the access token expires, a local reload still cannot renew it until Auth0 allows refresh tokens for this client.

## Booking

`apps/server/docs/booking-access.md` is the booking access rule. Clinic owners and staff get `Role.FacilityOwner` and `Role.FacilityStaff`, which the API derives from claimed `clinic_memberships` rows on every request (`apps/server/src/booking/facilityRoles.ts`). Do not read them from Auth0. Booking reads and writes take only the own-clinic scopes in `withClinicScope`, and every booking service still checks the facility through `apps/server/src/booking/access.ts`. Only a claimed membership opens a clinic's bookings, appointments, intake answers, uploads, calendar, and settings (#192). Admins hold `write:clinic_memberships` and set up clinic accounts in the admin app: the clinic list, members, interpretation, and SMS. They read no booking unless they are a member of that clinic. Do not bring back an every-clinic booking scope. Moderators get none. Keep the two roles' names apart in code, the schema, and tests. A clinic member (owner or staff) is `isClinicMember`, `isClinicOwner`, or `role`. An admin is `isAdmin`. Do not write one helper or field that means "owner or admin". Where both may do something, spell it out at the call site: `isAdmin || isClinicOwner(access, facilityId)`. Only `requested` and `confirmed` appointments hold a slot, and a status change is a compare-and-set on the current status. A new intake form is a `FormSource` in `apps/server/src/booking/formDefinitions.ts`; a clinic offers it through `booking_settings.form_definition_ids`. Booking is for visitors in Japan only (#173): `submitBooking` and `createBookingUploadUrl` go through `apps/server/src/booking/region.ts`, and the manage link stays open everywhere. Clinic notices go to the clinic's members only (#161). Do not fall back to directory emails: the facility contact, clinic-page doctors, or linked professionals never opted in. Booking Playwright specs book real times on the seeded showcase, in Chromium only, each on its own weekday. `apps/clinics/tests/e2e/clinicDashboard.spec.ts` signs in as the Auth0 test user and makes it an owner through `apps/server/scripts/e2e/clinicOwner.ts`, because a moderator has no booking access. A facility with bookings is not deleted (#169).

## Locale files

`packages/web-base/i18n/checkLocaleKeys.js` compares every file in `apps/web/i18n/locales` and `packages/web-base/i18n/locales` with that directory's `en.json`, and fails when a top-level group is in both. The layer holds the shared groups (`common`, `toast`, `themeManager`, `unsavedChanges`). Web typecheck runs it, and it does not write the locale files. A missing key, an extra key, or a `{token}` that does not match English fails the check. A value that is still the English sentence also fails, unless that key is listed in that directory's `sameAsEnglish.json` because it is a brand name, a person's name, or a word that is the same in that language. Add the translation. Do not copy the English sentence in to make the check pass. Translate new keys in the same pull request, with an assistant if you like (#372). Use `apps/web/i18n/healthGlossary.json` for health terms, change only keys that are missing or still English, and never put directory data or anything a user typed into a prompt. The site never calls a model at runtime.

## Developer docs

`apps/docs` is docs.findadoc.jp, the contributor site. It is built with Zensical and deployed to GitHub Pages by `.github/workflows/docs.yml` when `apps/docs` changes on `main`.

Update it in the same change that makes it wrong: a root or contributor-facing `pnpm` script, the Node or pnpm pin, an app or package, how something is set up, run, tested, or deployed, the stack, or the architecture. English is `apps/docs/docs/`. Japanese mirrors the same path under `apps/docs/docs/ja/`. Write both. A new page also goes under `nav` in `apps/docs/mkdocs.yml`.

`pnpm lint:docs` runs `apps/docs/scripts/checkDocs.mjs`. The Docs workflow runs it on every pull request, not only docs changes. It fails on a page without its mirror, a page missing from `nav`, a broken relative link, a `pnpm` command in code that no package defines, a Node or pnpm version that does not match `.nvmrc` or `packageManager`, Yarn, `npm run`, or `npx` in a code block, or a link to a retired single-app repo. Fix the page. Do not loosen the check to make it pass.

Rules that only code follows, such as `apps/server/docs/city-rules.md`, stay next to that code. The site links to them.

## Pull requests

A pull request title follows [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/#summary): `feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `perf:`, `test:`, `build:`, `ci:`, `chore:`, or `revert:`. `.github/workflows/lint-pr-title.yml` rejects anything else. Commit subjects use the same form.

## Node and pnpm

Node is pinned in the repo-root `.nvmrc` (24.22.0). pnpm 10.27.0 comes from the root `packageManager` field through Corepack. After `nvm use`, including on Windows, activate pnpm for that Node install before running `turbo` or `pnpm`:

```bash
corepack enable
corepack prepare pnpm@10.27.0 --activate
```

Without that shim, `turbo` fails with `Unable to find package manager binary`.

## GraphQL types

`apps/server/src/typeDefs/schema.graphql` is the only schema. Web, the API, and the MCP server import the generated types from `@findadoc/graphql`. Do not hand-write those types, and do not add another codegen config.

When a type, field, enum, input, query, or mutation changes in that schema, regenerate from the repo root before the change is finished:

```bash
pnpm generate
pnpm --filter @findadoc/graphql build
```

Commit `packages/graphql/src/index.ts` with the schema change. `pnpm generate` rewrites that file. The build compiles it so the rest of the workspace can import the new types.

Every web read of a facility, professional, or submission uses `packages/web-base/utils/graphqlSelection.ts`. That includes moderation, search, clinic, doctor, hub, sitemap, prerender, and the directory Playwright specs. A new field on one of those types fails web typecheck until that file names it. Do not paste a shorter field list into another query. Maps previews, city suggestions, and delete results are different types. They stay on their own selections.

The API reads whole rows with Kysely. It does not turn requested GraphQL fields into a column list. `Facility.healthcareProfessionalIds` and `HealthcareProfessional.facilityIds` are field resolvers. They load through the per-request DataLoaders in `apps/server/src/loaders.ts`, so a list runs one junction query, not one per row. A mutation that already returns those ids keeps them. A facility list that does not ask for `healthcareProfessionalIds` may return up to 1000 rows. Otherwise the limit is 100 (`apps/server/utils/requestedFields.ts`). A renamed column fails server typecheck through the Kysely table types in `apps/server/src/typeDefs/kyselyTypes.ts`. The text filters use `search_text`. That column is generated, so the seed does not insert it. `payment_options` may come back as a JSON string. The facility mapper parses that string, or uses the array, and otherwise returns `[]`.

`pnpm --filter @findadoc/server typecheck` also runs `apps/server/scripts/seed/data.ts`. `apps/server/scripts/seed/schema.ts` requires each seed type to name every required insert column. `facilities.supported_languages` is one of those columns. The first three seed professionals are dentists at Tokyo Minato facilities, and they speak English and Japanese. The address city is Minato, not Tokyo. Facet pages are generated only when one prefecture has three professionals in the same specialty, and random rows do not cluster. That pin is what writes `/tokyo/dentistry`.

Playwright starts the local Postgres container (`pnpm db:start`), then runs `pnpm db:reset` and `pnpm db:seed` before the API. `db:start` retries when the Postgres image is rate-limited. Migrations are the SQL files in `apps/server/supabase/migrations`. `apps/server/scripts/db/migrate.ts` applies them and records each version in `public.schema_migrations`. The Supabase CLI is not used. `pnpm db:push` migrates production and needs `DATABASE_URL`. Directory specs skip only when the local API connection is refused and this is not CI. In CI an API error, an empty seed, or a missing prerendered specialty facet fails the test. A local database that has not been reset onto the current migrations makes the professional list fail as `searchProfessionals` / `INTERNAL_SERVER_ERROR`. Reset and seed before changing the list query. `db:reset` only runs against the local database.
