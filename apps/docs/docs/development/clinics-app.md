# Clinics App

`apps/clinics` is Find a Doc for Clinics, the app clinic owners and staff sign in to at `clinics.findadoc.jp`. They manage their booking requests, calendar, team, and settings there. Like the admin app, it is a static Nuxt single-page app on the shared layer (`packages/web-base`), with its own Amplify app and its own deploy workflow. It uses the same API as the site.

Find a Doc is four apps, each on its own host:

| App | Host | Who signs in |
| --- | --- | --- |
| The directory (`apps/web`) | `findadoc.jp` | Nobody. Patients search without an account. |
| Book (`apps/book`) | `book.findadoc.jp` | Nobody. Patients book without an account. See [Book App](book-app.md). |
| Admin (`apps/admin`) | `admin.findadoc.jp` | Moderators and admins |
| Clinics (`apps/clinics`) | `clinics.findadoc.jp` | Clinic owners and staff |

## Pages

| Path | Page |
| --- | --- |
| `/` | The clinics you belong to, for bookings or for the listing only, your doctor profile, and your claims. With one clinic and nothing else, it opens that clinic. |
| `/{facilityId}` | One clinic's dashboard. Booking clinics get requests, calendar, export, settings, and team; a clinic whose listing you manage gets Listing, and its owner Doctors (`?tab=`). `?booking={id}` opens one request. |
| `/claim` | Find a clinic and start a claim. The clinic page on the site links here with `?facility={id}`. |
| `/claim/{claimId}` | One claim: who you are, one document, send, then the code from the moderator's call. |
| `/profile` | A doctor's own profile, once a clinic invited them by email. |

## Listing claims

A clinic does not need to take bookings with us to manage its listing. Anyone signed in can claim a published clinic: they give their name and role, attest they may act for it, and upload one official document (保険医療機関指定通知書, a copy of the 診療所開設届, or 履歴事項全部証明書). The contact check passes on its own when the sign-in email is on the clinic website's domain; otherwise a moderator calls the number already on the listing and reads a code the claimant types in. A moderator approves the claim in the admin app (`/claims`), and the claimant becomes the listing's owner.

The owner changes phone, website, email, languages, hours, payment, care offered, and the patient note at once. Names, address, and the map pin go to a moderator (`/change-requests` in the admin app). The owner invites each listed doctor by email; the doctor signs in with it, edits their languages, specialties, gender, and note, and sends their 医籍登録番号 for a moderator to check in the MHLW search (`/license-checks`). A name change waits for a moderator.

Booking stays separate: only an admin starts a booking plan, with the "Takes bookings" switch on the clinic account in the admin app. The rules, the stored data, and how long it is kept are in `apps/server/docs/listing-claims.md`. [Listing Verification](listing-verification.md) explains how the parts fit together and how documents are stored.

The site's old `/clinic-dashboard/{facilityId}` URLs answer with a 301 to `/{facilityId}` here, in every locale, so links in old emails still work. `{slug}.findadoc.jp/dashboard` sends staff to their clinic here too. Booking emails link to this app (`clinicDashboardUrl` in `apps/server/src/booking/links.ts`). Production links to `https://clinics.findadoc.jp` and any other API to `http://localhost:3002`. A deployed API that is not production sets `CLINICS_URL` to its own clinics app.

## Who can use it

- The app checks the session before it shows any page (`components/ClinicsSession.vue`). A signed-out visitor goes to Auth0 and comes back to the same path.
- The API decides which clinics an account sees and what it may change, with the booking rules in `apps/server/docs/booking-access.md`. Owners and staff see only their own clinic's bookings. Admins and moderators get no booking access here, and the app does not add any.
- The header wears the clinic's logo and colour. It has a language picker, Switch clinic when the account has more than one clinic, and Sign out.

## Languages

Every site language, because clinic staff work in many. The app picks the language from the browser and remembers a choice in the `findadoc_clinics_locale` cookie. Paths carry no locale. Locale files are `apps/clinics/i18n/locales/*.json`, and `pnpm lint:locales` checks them like the site's.

## Run it locally

Start the clinics app and the local API:

```bash
pnpm dev:clinics
```

The app runs at `http://localhost:3002`. It signs in with the same Auth0 application as the other apps. On localhost, Auth0 keeps the session in localStorage, so a reload keeps you signed in. The deployed app keeps it in memory.

Clinic logos are files of the site, so the app loads them from `https://www.findadoc.jp`. The local seed's showcase clinic is in `apps/server/docs/booking-showcase.md`.

## Tests

```bash
pnpm --filter @findadoc/clinics test
```

- `apps/clinics/tests/*.test.ts` run in plain Node. They cover the sign-in settings, the session states, clinic logos, and testing mode.
- `apps/clinics/tests/vitest/` runs in a Nuxt environment on jsdom (`vitest.nuxt.config.ts`). It covers the dashboard tabs, payment settings, weekly hours, export, the calendar's Japan time, and who sees each tab.

The Playwright specs in `apps/clinics/tests/e2e/` sign in as the Auth0 test user, make it an owner of the showcase clinic, and change real bookings in the local seed. Patients book on the site, so start the site's e2e server (`pnpm --filter @findadoc/web dev:e2e`, port 4242) and the local API first, with the Auth0 test credentials in `apps/clinics/.env`:

```bash
pnpm --filter @findadoc/clinics test:e2e:headless
```

Playwright starts the clinics app's `dev:e2e` script, a testing-mode build on port 3002. In testing mode the app takes the access token from the `auth_token` cookie that the setup writes, and the API still checks that token. Only the Playwright workflow sets `NUXT_IS_TESTING_MODE`. `tests/testingMode.test.ts` fails if `clinics.yml` ever sets it. The spec books as a patient in the book app: set `E2E_BOOK_URL` when it is not on `http://localhost:3003`.

## Security

- Every page is `noindex`, `robots.txt` disallows everything, and Amplify sends `X-Robots-Tag: noindex, nofollow`.
- No analytics loads. Sentry uses the same settings as the site (`sendDefaultPii: false`). Patient answers never go into a URL or a log.
- The Content-Security-Policy is `CLINICS_CONTENT_SECURITY_POLICY` in `infra/lib/clinicsStack.ts`. Scripts load from the app's own origin only: the build moves every inline script into a file (`packages/web-base/nuxt/externalInlineScripts.ts`) and fails if one is left. Images come from the site (logos) and the uploads bucket (payment QR images). The browser talks only to the API, Auth0, Sentry, and the uploads bucket, which takes presigned uploads.

## Deploy

`.github/workflows/clinics.yml` builds the app on every pull request and every push to `main` that touches what the app is built from: `apps/clinics` outside `tests/`, the shared packages, the API schema (`apps/server/src/typeDefs/schema.graphql`), or the workspace and CI setup files. A change only to tests does not deploy it. It publishes to the `findadoc-clinics` Amplify app: `main` on a push, and a `pr-<number>` preview on a pull request. `web-preview-cleanup.yml` deletes the preview when the pull request closes.

The `FindadocClinics` stack makes the Amplify app and its GitHub roles, and the infra workflow publishes the app after every deploy. The stack also writes the app id to the SSM parameter `/findadoc/amplify/findadoc-clinics/app-id`. The API stack reads it when it deploys, so the API accepts the app's `main` and `pr-<number>` origins without anyone copying the id.

Auth0 is outside AWS, so set it up by hand once. In the Auth0 application, add `https://clinics.findadoc.jp` and `http://localhost:3002` to Allowed Callback URLs, Allowed Logout URLs, and Allowed Web Origins. For previews, also add `https://*.<app id>.amplifyapp.com`, where the app id is the stack's `AmplifyAppId` output.

Billing comes later, as an owner-only page for each clinic in this app.

`infra/README.md` has the hosting details.
