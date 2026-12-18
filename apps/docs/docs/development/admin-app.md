# Admin App

`apps/admin` is the app moderators and admins sign in to, at `admin.findadoc.jp`. It is a static Nuxt single-page app on the shared layer (`packages/web-base`), with its own Amplify app and its own deploy workflow. It uses the same API as the site.

Moderation lives here. Each list has its own path, and each record its own page:

| Path | Page |
| --- | --- |
| `/submissions`, `/submissions/{id}` | Submissions, and the review form for one |
| `/facilities`, `/facilities/new`, `/facilities/{id}` | Facilities, the create form, and the edit form |
| `/healthcare-professionals`, `/healthcare-professionals/new`, `/healthcare-professionals/{id}` | Healthcare professionals, the create form, and the edit form |
| `/clinics`, `/clinics/{facilityId}` | Clinic accounts (admins only), and one clinic's account: invite or remove its owner and staff, and turn interpretation or SMS on. The clinic's booking dashboard is in the [clinics app](clinics-app.md). |

`moderationRoute` in `apps/admin/utils/moderationRoutes.ts` maps a path to its screen. Moderation lives only here. The site has no My page: `/my-page` is a 404, and the site signs nobody in. Clinic owners and staff sign in to the [clinics app](clinics-app.md). The submissions list opens on New and User feedback, the work waiting for a moderator.

## Who can use it

- The app checks the session before it shows any page. A signed-out visitor goes to Auth0 and comes back to the same path.
- A signed-in user needs a moderation or admin scope (`read:submissions`, `write:clinic_memberships`, `read:users`, or `read:logs`). Anyone else sees a "No access" page and the app loads no data.
- The menu comes from your effective scopes (`currentUserAccess`). Clinic accounts need `write:clinic_memberships`, so a moderator never sees them, and `/clinics` shows a moderator "Page not found".
- The API checks every call again. The app only decides what to show.

The rules live in `apps/admin/utils/adminAccess.ts` and `apps/admin/utils/adminSession.ts`.

## Languages

English and Japanese only. Moderators and admins work in those two languages, and the directory data is held in them. Locale files are `apps/admin/i18n/locales/en.json` and `ja.json`, and `pnpm lint:locales` checks them like the site's. The app picks the language from the browser and keeps no cookie.

## Run it locally

Start the admin app and the local API:

```bash
pnpm dev:admin
```

The app runs at `http://localhost:3001`. It signs in with the site's Auth0 application, so a moderator account on the site works here too. On localhost, Auth0 keeps the session in localStorage, so a reload keeps you signed in. The deployed app keeps it in memory.

Links that leave the app, such as a clinic page, go to the local site (`http://localhost:3000`) when the app runs on the local API. To follow them, start the site alone with `pnpm --filter @findadoc/web dev`. `pnpm dev:web` would start a second API on the same port.

## Tests

```bash
pnpm --filter @findadoc/admin test
```

This runs two sets of tests:

- `apps/admin/tests/*.test.ts` run in plain Node. They cover who may open the app and each section, the menu for each role, the moderation paths, the sign-in settings, testing mode, and the inline-script step.
- `apps/admin/tests/vitest/` runs in a Nuxt environment on jsdom (`vitest.nuxt.config.ts`). It covers the moderation components, composables, and Pinia stores.

The Playwright specs in `apps/admin/tests/e2e/` sign in as the Auth0 test user and save real edits to the local seed. Run them with the local API up and the Auth0 test credentials in `apps/admin/.env`:

```bash
pnpm --filter @findadoc/admin test:e2e:headless
```

Playwright starts the admin app's `dev:e2e` script, a testing-mode build on port 3001. In testing mode the app takes the access token from the `auth_token` cookie that the setup writes, instead of the Auth0 page, and the API still checks that token. Only the Playwright workflow sets `NUXT_IS_TESTING_MODE`. `tests/testingMode.test.ts` fails if `admin.yml` ever sets it.

## Security

- Every page is `noindex`, `robots.txt` disallows everything, and Amplify sends `X-Robots-Tag: noindex, nofollow`. No page on the site links to the app.
- No analytics loads. Sentry uses the same settings as the site (`sendDefaultPii: false`).
- The Content-Security-Policy is `ADMIN_CONTENT_SECURITY_POLICY` in `infra/lib/adminStack.ts`. Scripts load from the app's own origin only. The build moves every inline script into a file under `/_nuxt/` (`packages/web-base/nuxt/externalInlineScripts.ts`), and it fails if one is left. The only other origins are the API, Auth0, and Sentry.

## Deploy

`.github/workflows/admin.yml` builds the app on every pull request and every push to `main` that touches `apps/admin`, the shared packages, or the workspace files. It publishes to the `findadoc-admin` Amplify app: `main` on a push, and a `pr-<number>` preview on a pull request. `web-preview-cleanup.yml` deletes the preview when the pull request closes. A change only under `apps/admin` does not run the site's workflow. A change in `packages/web-base` runs both.

Publishing waits until the Amplify app exists. The one-time setup is:

1. In the site's Auth0 application, add `https://admin.findadoc.jp` and `http://localhost:3001` to Allowed Callback URLs, Allowed Logout URLs, and Allowed Web Origins.
2. Merge the change. The infra workflow deploys the `FindadocAdmin` stack.
3. In the repository settings, add the variable `ADMIN_APP_DEPLOYED` with the value `true`. Setting it starts nothing, so publish once by hand: `gh workflow run admin.yml --ref main`. After that, every push to `main` that touches the app, and every infra deploy, publishes it.
4. Add the admin app id (the stack's `AmplifyAppId` output, `d3pey48152keu7`) to `API_AMPLIFY_APP_IDS` in `infra/lib/environment.ts`, so the API accepts its previews, and add `https://*.d3pey48152keu7.amplifyapp.com` to the same three Auth0 lists. Both are done.

The admin app shares the site's Auth0 application until sign-in moves to Cognito. A second factor for admin sign-in only comes with that move.

`infra/README.md` has the hosting details.
