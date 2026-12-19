# Book App

`apps/book` is Find a Doc Book at `book.findadoc.jp`. A patient books a clinic visit there and manages it from the link in their email. Nobody signs in. Like the admin and clinics apps, it is a static Nuxt single-page app on the shared layer (`packages/web-base`), with its own Amplify app and its own deploy workflow. It uses the same API as the site.

Find a Doc is four apps, each on its own host:

| App | Host | Who uses it |
| --- | --- | --- |
| The directory (`apps/web`) | `findadoc.jp` | Anyone. Nobody signs in. |
| Book (`apps/book`) | `book.findadoc.jp` | Patients. Nobody signs in. |
| Admin (`apps/admin`) | `admin.findadoc.jp` | Moderators and admins |
| Clinics (`apps/clinics`) | `clinics.findadoc.jp` | Clinic owners and staff |

## Pages

Paths keep the site's locale prefixes: English has none, and every other language is `/{locale}/…`, such as `/ja-JP/manage`. The URL is the language, so the app does not read the browser's language.

| Path | Page |
| --- | --- |
| `/{facilityId}` | A clinic's Book page: the intake form, open times, uploads, and send. A clinic site id or slug also works and is replaced with the facility id. Optional query params are `duration`, `start`, `practitioner`, `form`, and `service`. |
| `/manage#{token}` | The patient's private link from the confirmation email: the visit's status and cancel. The token is in the fragment, so it never reaches a server or CDN log. |
| `/` | Goes to the Find a Doc home page. A patient books from a clinic's own link. |

Links into the app: the Book button on a clinic's hostname (`{slug}.findadoc.jp/book` bounces here) and on its directory clinic page, and the manage link in booking emails (`patientBookingUrl` in `apps/server/src/booking/links.ts`). Production links to `https://book.findadoc.jp`, and any other API to `http://localhost:3003`. A deployed API that is not production sets `BOOK_URL` to its own book app. The helpers that build a Book URL are in `packages/web-base/utils/booking/bookUrl.ts`.

The site's old addresses, `/book/{id}` and `/book/manage` in every locale, answer with a 301 to the same path here (`siteRules` in `infra/lib/webStack.ts`), so links in emails already sent still work. The browser keeps the manage link's `#token` across the redirect. Issue #477 removes those redirects once the old links are gone.

## Preview gate

While `CLINIC_LANDING_MODE` (`packages/web-base/utils/clinicPreview.ts`) is `preview`, a Book page is behind the same cookie as the site's clinic landings. `?preview=1` sets `online_clinic_preview`, `?preview=0` clears it, and without it the page is a 404 (`middleware/booking-preview.ts`). The manage link is never gated, so a patient can always cancel.

A cookie belongs to the host that set it. A link from the site or a clinic hostname into the book app adds `?preview=1` while the mode is `preview`, so a visitor who passed the gate there passes it here too. The directory clinic page adds its Book button in the browser only, so it is never in the prerendered HTML.

## Branding

A clinic with a clinic page brands the Book page and the manage page: its logo or wordmark in the header and its colour (`layouts/default.vue`). The logo is a file of the site, so the app loads it from there. Until the clinic loads, and for a clinic with no clinic page, the header is Find a Doc's. The footer is "Powered by Find a Doc, Japan" with the site's privacy policy and terms, which are pages of the site.

## Languages

Every site language. Locale files are `apps/book/i18n/locales/*.json`, and `pnpm lint:locales` checks them like the site's. Words that stay the same in a language are in `apps/book/i18n/sameAsEnglish.json`.

## Run it locally

Start the book app and the local API:

```bash
pnpm dev:book
```

The app runs at `http://localhost:3003`. Open the seeded showcase clinic, the multilingual online clinic, at `http://localhost:3003/c32c316a-a368-499b-abaf-c5c973cb67e5?preview=1`. Links to the site go to `http://localhost:3000`, so run the site too (`pnpm dev:web`) to follow them or to try a clinic hostname's Book button. The showcase is in `apps/server/docs/booking-showcase.md`.

## Tests

```bash
pnpm --filter @findadoc/book test
```

`apps/book/tests/vitest/` runs in a Nuxt environment on jsdom. It covers the form fields, the region notice, interpretation, Japan time, the doctor picker, the layout's branding, the manage page, and the Book URLs.

The Playwright specs in `apps/book/tests/e2e/` book real times on the seeded showcase against the local API, in Chromium only, each on its own weekday. Start the local API with a reset and seeded database first:

```bash
pnpm --filter @findadoc/book test:e2e:headless
```

Playwright starts the app's `dev:e2e` script on port 3003. The spec for a clinic hostname's Book button also needs the site's e2e server: set `E2E_SITE_URL` (`http://localhost:4242` in CI). Without it, that spec is skipped.

## Security

- Every page is `noindex`, `robots.txt` disallows everything, and Amplify sends `X-Robots-Tag: noindex, nofollow`.
- No analytics loads, so there is no cookie banner. Sentry uses the same settings as the site (`sendDefaultPii: false`). Patient answers never go into a URL or a log.
- The Content-Security-Policy is `BOOK_CONTENT_SECURITY_POLICY` in `infra/lib/bookStack.ts`. Scripts load from the app's own origin only: the build moves every inline script into a file (`packages/web-base/nuxt/externalInlineScripts.ts`) and fails if one is left. Images come from the app and the site (logos). The browser talks only to the API, Sentry, and the uploads bucket, which takes presigned uploads. There is no sign-in origin.
- Booking is for visitors in Japan only, and the API checks it (`apps/server/src/booking/region.ts`). Signed-out writes are rate-limited by the API.

## Deploy

`.github/workflows/book.yml` builds the app on every pull request and every push to `main` that touches `apps/book`, the shared packages, or the workspace files. It publishes to the `findadoc-book` Amplify app: `main` on a push, and a `pr-<number>` preview on a pull request. `web-preview-cleanup.yml` deletes the preview when the pull request closes.

The `FindadocBook` stack makes the Amplify app and its GitHub roles, and the infra workflow publishes the app after every deploy. The stack also writes the app id to the SSM parameter `/findadoc/amplify/findadoc-book/app-id`. The API stack reads it when it deploys, so the API accepts the app's `main` and `pr-<number>` origins without anyone copying the id.

Before the first deploy of `FindadocBook` its roles do not exist, so publishing is skipped while the repository variable `BOOK_APP_DEPLOYED` is unset. The build still runs. After that deploy, an admin sets `BOOK_APP_DEPLOYED` to `true` and runs `book.yml` on `main` once.

`infra/README.md` has the hosting details.
