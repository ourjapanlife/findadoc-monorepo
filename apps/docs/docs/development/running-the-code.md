# Running the Code

Everything lives in one repository, [findadoc-monorepo](https://github.com/ourjapanlife/findadoc-monorepo). It is a pnpm workspace run by [Turborepo](https://turborepo.com/). Install once at the root and run every task from there.

## Prerequisites

- **Node.js** 24.22.0, pinned in `.nvmrc` (we recommend [nvm](https://github.com/nvm-sh/nvm) or [fnm](https://github.com/Schniz/fnm))
- **pnpm** 10.27.0, through [Corepack](https://nodejs.org/api/corepack.html)
- **Docker**, only for the API's local Postgres database
- **Python** 3.10 or later, only for this documentation site

**Recommended IDE plugins** (VS Code):

- [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint)
- [Vue Official](https://marketplace.visualstudio.com/items?itemName=Vue.volar)
- [Tailwind CSS IntelliSense](https://marketplace.visualstudio.com/items?itemName=bradlc.vscode-tailwindcss)

## Clone and Install

`nvm use` switches Node. Activate pnpm for that Node install before running `pnpm` or `turbo`. On Windows this step is required.

```bash
git clone https://github.com/ourjapanlife/findadoc-monorepo.git
cd findadoc-monorepo
nvm use
corepack enable
corepack prepare pnpm@10.27.0 --activate
pnpm install
```

`pnpm install` also sets up Husky, which runs `pnpm exec turbo lint typecheck` before each push.

If the checkout lives in OneDrive, pnpm's file links can fail. Install with a copy instead:

```bash
pnpm install --config.package-import-method=copy
```

## Start Everything

```bash
pnpm dev
```

This starts the website, the GraphQL API against a local database, and the MCP server. Other ways to start:

| Command | What it starts |
|---------|----------------|
| `pnpm dev` | Site, local API, and MCP server |
| `pnpm dev:web` | Site and local API, without the MCP server |
| `pnpm dev:seeded` | Resets and seeds the local database, then the site and API |
| `pnpm dev:server` | Local API only |
| `pnpm dev:admin` | Admin app and local API ([Admin App](admin-app.md)) |
| `pnpm dev:mcp` | MCP server over STDIO |
| `pnpm dev:mcp:http` | MCP server over Streamable HTTP |

The site runs at `http://localhost:3000`. The API runs at `http://127.0.0.1:4000`. A local site always uses the local API: the production API refuses `localhost` and `127.0.0.1` origins (`apps/server/src/apiCors.ts`).

## Website (`apps/web`)

### Signing in

The site signs nobody in. Moderation is in the admin app (`pnpm dev:admin`, [Admin App](admin-app.md)), and the clinic dashboard is in the clinics app (`pnpm dev:clinics`, [Clinics App](clinics-app.md)). Ask a core maintainer on Slack for test credentials.

### Clinic landings

A clinic that owns a page is a `clinic_sites` row, seeded from `apps/server/scripts/seed/clinicSiteContent.ts`. The first one is `/clinic/multilingual-online-clinic`. Its directory facility is `c32c316a-a368-499b-abaf-c5c973cb67e5`. The seed leaves that facility unresolved, because the page has no municipality. Accounts will attach through `clinic_memberships`. `pnpm dev` is Turbo and talks to the local API. Open `/clinic/multilingual-online-clinic?preview=1` to store a cookie for 30 days. Without that cookie the URL is a 404, `noindex`, and left out of the sitemap. `?preview=0` clears the cookie. There is no environment variable. Run the API against a seeded database so the page can load.

The link to put on a poster is `https://multilingual-online-clinic.findadoc.jp/`. The clinic breadcrumb, `/clinic/multilingual-online-clinic`, and the directory address that ends in `--{id}` redirect there. Book on the clinic host (`https://multilingual-online-clinic.findadoc.jp/book`) sends the visitor to the book app, `https://book.findadoc.jp/c32c316a-a368-499b-abaf-c5c973cb67e5` (`http://localhost:3003/…` locally, so run `pnpm dev:book` too; see [Book App](book-app.md)). That facility id is the reusable param. Directory clinic pages use the same path. A clinic with a clinic page (only the showcase today) brands the booking page, the `/manage` link, and its dashboard in the clinics app: the header shows its logo, or its wordmark (多言語オンラインクリニック on Japanese pages, Multilingual Online Clinic in every other language), the buttons use its colour, and the footer is “Powered by Find a Doc, Japan” with the theme toggle. The dashboard header keeps sign-out and, for members of more than one clinic, Switch clinic. A clinic without a clinic page and the clinic picker keep the Find a Doc for Clinics header. The form uses the same language selector as the rest of the site, and the answers stay when the language changes. The clinic offers 15, 30, 45, or 60 minute visits; patients pick a required start that fits the chosen length inside the clinic's weekly hours and extra open time, minus closures. The seed gives the showcase weekday hours, 09:00–12:00 and 13:00–17:00 JST. The booking form needs no sign-in. While clinic landings are in preview, open it with `?preview=1` once; without the cookie that sets, the Book page is a 404. Bookings, the calendar, and settings are only in the clinics app (`http://localhost:3002/c32c316a-a368-499b-abaf-c5c973cb67e5` locally), for a claimed owner or staff member of that clinic. An admin sets up clinic accounts in the admin app (Clinic accounts) and never sees a clinic's bookings. To test the dashboard locally, make yourself an owner of the showcase: invite your own email as an admin in the admin app's Clinic accounts, or run `pnpm --filter @findadoc/server e2e:clinic-owner <your Auth0 sub> c32c316a-a368-499b-abaf-c5c973cb67e5`. Run it again after each reseed. Identity and insurance uploads expire. On AWS a daily Lambda deletes them. Locally, list them with `pnpm --filter @findadoc/server purge:booking-uploads`, and delete them with `pnpm --filter @findadoc/server purge:booking-uploads:write`. On localhost, typed answers are saved in this browser automatically. Leaving with unsaved answers shows the same leave guard as moderation. The online-consult form starts a visit as pending payment and emails the patient payment instructions. The seed gives the showcase fake payment settings (an `example.com` card link, テスト銀行, and a placeholder QR), which the Settings tab of the clinic dashboard changes. Locally no email is sent: the API logs it, and also writes it to `apps/server/.email-previews/`, where `index.html` opens in a browser with the QR image. The preview image is that clinic’s icon. The landing header uses the clinic’s stored brand color. An admin of that hospital still edits the facility itself.

The same page answers two hosts. This starts the seeded API and the site:

```bash
pnpm dev:seeded
```

- Domain path: `http://127.0.0.1:3000/clinic/multilingual-online-clinic?preview=1`
- Clinic hostname: `http://multilingual-online-clinic.localhost:3000/?preview=1`

Browsers resolve `*.localhost` to this machine, so no hosts-file entry is required. The hostname itself is the clinic: `http://multilingual-online-clinic.localhost:3000/` stays on `/`, and `/book` sends the visitor to the book app. Other pages on that host, including `/submit` and `/clinic/multilingual-online-clinic`, redirect to `/`. Images and scripts stay put. The preview cookie belongs to the host that set it, so each host needs its own `?preview=1`. `?preview=0` clears it on that host. The canonical URL is the subdomain.

`www`, `api`, `mcp`, `docs`, and `admin` are not clinic hosts.

The canonical URL is `https://{slug}.findadoc.jp/`. The www path and the shareable id are other doors, and both redirect to that host.

### Amplify and Route 53

The DNS zone stays in Route 53. Do not change the nameservers. Amplify already serves `*.findadoc.jp` for the production branch, so a clinic hostname is that wildcard. A pull request preview is a separate Amplify host. It is not `{slug}.findadoc.jp`. On that host, open `/clinic/multilingual-online-clinic?preview=1`. The build copies the app shell to that path, the query stores the cookie for 30 days, and the page reads the clinic from `https://api.findadoc.jp`. The API allows `main` and `pr-<number>` only on our own Amplify apps: each app's stack writes its id to SSM, and the API stack reads those ids at deploy time and passes them to the Lambda as `AMPLIFY_APP_IDS`. A new web app's stack is added to `siteStacks` in `infra/bin/findadoc.ts`, or its previews cannot call the API. The showcase row has to be in that database. `*` does not include `findadoc.jp` itself. Records that already exist for `www`, `api`, `mcp`, and `docs` are more specific than `*` and stay as they are. The clinic slug does not change.

Redirect and rewrite rules belong to the Amplify app, in `siteRules()` in `infra/lib/webStack.ts`. Previews use the production app's rules, so a rule change is first live after the `Infra` workflow deploys it from `main`. Amplify honours `<*>` only at the end of a source and ignores any other rule with it. `pnpm --filter @findadoc/infra test` checks that and the rule order.

Pages are slashless files (`about.html`), and Amplify serves `/about` from `about.html` itself, so no rule rewrites pages. The last rule serves `/404.html` with status 404 (`404-200`) for a path with no file. No rule may rewrite a miss to `/<*>.html` before it: Amplify answers that missing target with an empty 404. A missing `.md` URL gets `/404.md` with status 404 instead, from a rule ahead of the client-route rewrites, so an agent that asks for a markdown twin never gets HTML, even under `/u/<*>`. That rule's source is a regular expression (`</^.*\.md$/>`), because Amplify honours `<*>` only at the end of a source. The first rule sends the apex, `findadoc.jp`, to `www.findadoc.jp` with a 301. A domain source takes no path (Amplify ignores the rule if it has one) and Amplify keeps the request path. Clinic hostnames do not match it. Amplify 301s a slashless path that has no file to the slashed path, so a rule must never redirect a slashed URL to the slashless one: it would loop. Instead, before it publishes to Amplify, the `Web` workflow runs `pnpm --filter @findadoc/web prerender:slash-redirects` on the site. That writes `about/index.html` for every page, an instant redirect to `/about` with `/about` as its canonical (`apps/web/utils/nuxt/slashRedirects.ts`). Generate does not write these files: local `serve` would answer `/about` with `about/index.html`, and the page would redirect to itself. `.github/scripts/check-site-urls.sh` checks pages, slashed page URLs, unknown paths, the markdown 404, and the apex redirect. The `Web` workflow runs it on each pull request preview and on www.findadoc.jp after a deploy, and the `Infra` workflow runs it after each infra deploy.

A clinic or doctor URL ends in its id (`/clinic/tokyo/minato/{slug}--{id}`), and the slug before it comes from the name and the city. When a moderator fixes either, the URL changes. Before the slashed-URL step, on `main` only, the `Web` workflow runs `pnpm --filter @findadoc/web prerender:moved-redirects` on the site (`apps/web/utils/nuxt/movedDirectoryRedirects.ts`). It reads the old paths from `/directory-paths.json`, which the last deploy published, and from the live sitemap. For each old path whose id is still published, it writes `old.html` and `old/index.html`, the same instant redirect to the current page, in the same locale where that page exists. A path whose listing is gone stays a 404. It then publishes the next `/directory-paths.json`, with only the paths of listings that are published now, so the file never names a hidden or archived listing. The step needs a history, because a new one would drop every old path. Each production deploy also keeps its history as the `directory-path-history` workflow artifact for 90 days, and the next deploy merges the newest one with the live file, because rolling the site back in Amplify brings back an older live history. The step fails only when neither exists. A missing live sitemap only warns. The site check after a production deploy fails if the history is missing (`PATH_HISTORY=1`).

Client routes get `/200.html`, the app shell, with status 200: `/book` (a clinic hostname's bounce to the book app) and `/dashboard`, and every path under `/u`. Every path under `/book` answers with a 301 to the same path on `book.findadoc.jp`, keeping its locale. `/clinic-dashboard` and every path under it answer with a 301 to the same clinic on `clinics.findadoc.jp`, and `/login` with a 301 to the home page. Amplify applies a 200 rewrite before a 404-200 rule, whatever their order, so the rule for those trees is a regular expression that skips `.md`. The slash-redirects step also gives `200.html` `lang="en-US"` and a `noindex` robots tag, and each redirect page carries its page's `lang` and the site title. `robots.txt` disallows the old signed-in paths, so leftover links stay out of the index. It is generated from `robotsTxt()` in `apps/web/utils/seo.ts`, so change that and write the file again.

Custom headers are also in `webStack.ts`, in `siteHeaderRules()`. They set the content type of text files, `X-Robots-Tag: noindex` on `.md` twins so search engines index the HTML page and not its copy, and a one-year `immutable` cache on `/_nuxt/*.js` and `/_nuxt/*.css`. `SECURITY_HEADERS` in `infra/lib/amplifySiteStack.ts` adds the same security headers on every path of every app: HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN`, and `Content-Security-Policy: frame-ancestors 'self'`. `/_nuxt/builds/latest.json` changes on every deploy, so it is never cached as immutable. With `HEADERS=1`, `check-site-urls.sh` also checks the headers. Amplify applies new custom headers only when the site is next published, so after its deploy the `Infra` workflow starts the `Web` workflow on main to publish it again. Its `Check the live headers` job then retries the check for up to an hour, until a publish after the deploy has applied them. A newer push to main can replace the waiting `Web` run; that newer run publishes instead.

`WebStack` is one use of `AmplifySiteStack` (`infra/lib/amplifySiteStack.ts`), which makes an Amplify app, its production branch, its names on the domain, and a deploy role and a preview role that may publish only to that app. A second web app gets its own stack from the same class, with its app name, subdomain prefixes, package, output directory, rules, and role names. Its workflow builds only that package with `pnpm --filter` and publishes with `bash .github/scripts/amplify-hosting.sh deploy <app-name> <branch> <publish-dir>`. Previews use the same `pr-<number>` branch names, and the API already allows `main` and `pr-<number>` on any Amplify default domain.

### New clinic and doctor pages

Clinic and doctor pages are written at build time, so a clinic or doctor created, renamed, or archived in moderation is not on the site, or not gone from it, until the next build. Moderators archive a clinic or doctor with a reason instead of deleting it: the record and its links are kept, the API hides it from every public read, and a moderator can unarchive it. A clinic that is not ready for the public, such as one testing booking, is hidden instead: the API leaves it out of search, its clinic page, hubs, the sitemap, and doctor pages, but it keeps taking bookings through its booking link and clinic site. An archived clinic takes no bookings. Hiding and unhiding also wait for the next build. The `Directory refresh` workflow (`.github/workflows/directory-refresh.yml`) runs once a day. It compares every clinic and doctor in the public API with the live `sitemap.xml` and runs the `Web` workflow only when a page is missing or out of date. When the API does not answer in full, the check fails and nothing is rebuilt. Run it from the Actions tab to publish a change sooner, or run the check locally:

```bash
pnpm --filter @findadoc/web check:directory-drift
```

It prints counts only, not names.

### Storybook

```bash
pnpm --filter @findadoc/web storybook
```

Storybook runs at `http://localhost:6006`.

### Production Build

```bash
pnpm --filter @findadoc/web build
```

This prerenders the site into `apps/web/.output/public`.

Production splits the prerender. The `Web` workflow fetches the directory once into a file, prerenders five shares of the clinic, doctor, hub, and facet pages in parallel jobs from that same file, then merges them and publishes. Shard 0 also renders the pages every build has (home, about, sitemap) and writes the search snapshot. The sitemap lists only the clinic, doctor, hub, and facet pages built from that file, so it never names a page the build did not make. You can run the same steps locally:

```bash
pnpm --filter @findadoc/web prerender:directory /tmp/prerender-directory.json
NUXT_PRERENDER_DIRECTORY_FILE=/tmp/prerender-directory.json NUXT_PRERENDER_SHARD=0/2 NUXT_BUILD_ID=local pnpm --filter @findadoc/web build
```

Build the other shard with `NUXT_PRERENDER_SHARD=1/2`, copy each `apps/web/.output/public` aside, then merge them, shard 0 first. The merge also joins the build manifest, so the browser loads each page's payload:

```bash
pnpm --filter @findadoc/web prerender:merge /tmp/site /tmp/shard-0 /tmp/shard-1
```

How many shards: each `Prerender N of M` job writes one line to the run's summary page, with its routes and seconds. A shard also spends about a minute on setup and building the app, whatever its share. In November 2026, 5,134 routes took 25 to 31 seconds a shard with four shards; production uses five, to keep the build quick as the directory grows. Add shards when the slowest one nears about 10 minutes, well inside the 45-minute job limit; use fewer when every shard takes seconds, since each one pays the minute of setup. `PRERENDER_SHARD_MAX` in `apps/web/utils/prerenderShard.ts` caps the count at 16. The count is the list of shards in `.github/workflows/web.yml`.

`NUXT_PRERENDER_SHARD` is `index/count`. Every shard of one build needs the same directory file and the same `NUXT_BUILD_ID`. With neither set, one build fetches the directory and renders every page. The directory is bundled into the server build as modules, not runtime config: Nitro copies runtime config for every page it renders, so a directory there makes every page slower as the directory grows.

## API (`apps/server`)

!!! note
    The API needs Docker for its local Postgres database. `pnpm db:reset` starts it if it is not running.

```bash
pnpm db:start            # start the local Postgres database in Docker on 127.0.0.1:54322
pnpm check:db            # confirm the local database is running on 127.0.0.1:54322
pnpm db:reset            # drop and recreate the local database, then apply every migration
pnpm db:seed             # load the seed data
pnpm dev:server          # start the API
```

`PGHOST` and `PGPORT` choose the database for all of these, the API, and the API tests. They default to `127.0.0.1` and `54322`. `pnpm db:reset` and `pnpm db:seed` refuse any host that is not this machine.

### Port 54322 Is Taken { #port-taken }

`pnpm db:start` names the Docker container that holds the port. Something outside Docker, such as a Postgres installed on this machine, it reports only as outside Docker. Find that process with `lsof`. Stop whatever holds the port before you reset or seed, or those commands change its database instead of `findadoc-db`. Stopping a Docker container keeps its data.

```bash
lsof -nP -iTCP:54322 -sTCP:LISTEN  # any process on the port, in Docker or not
docker stop <container>            # a container: the name pnpm db:start printed
pnpm db:start
```

Stop a Postgres installed on this machine through its service manager (`brew services stop postgresql@17`, `sudo systemctl stop postgresql`), or keep it and use another port as below.

To keep the other database running, use another port, and set the same `PGPORT` for every command and the API:

```bash
PGPORT=54333 pnpm db:start
PGPORT=54333 pnpm db:reset
```

### Debugging

You can debug the API with VS Code: open the **Run and Debug** tab, choose **JavaScript Debug Terminal**, then run `pnpm dev:server` in that terminal. The debugger connects automatically. Add breakpoints by clicking on line numbers.

### Testing with Apollo Explorer

Once the API is running at `http://127.0.0.1:4000`:

1. Navigate to the **Explorer** section from the menu
2. Click **query: Query** under "Root Types"
3. Click the **+** button to see available fields
4. Select fields to add them to the query builder
5. For types requiring an ID (e.g., `Facility` or `HealthcareProfessional`), add the ID in the **Variables** window as a string

## MCP Server (`apps/mcp`)

```bash
pnpm dev:mcp             # STDIO, for Claude Code and the MCP Inspector
pnpm dev:mcp:http        # Streamable HTTP
pnpm --filter @findadoc/mcp build
```

See `apps/mcp/README.md` for the tool list and client setup.

## GraphQL Types

`apps/server/src/typeDefs/schema.graphql` is the only schema. The site, the API, and the MCP server import types generated from it through `@findadoc/graphql`. After you change the schema, regenerate them and commit `packages/graphql/src/index.ts`:

```bash
pnpm generate
pnpm --filter @findadoc/graphql build
```

CI fails if the committed types do not match the schema.

## Linting and Tests

```bash
pnpm lint                # every package
pnpm lint:fix
pnpm typecheck           # includes the locale key check
pnpm test                # web, MCP, and utils unit tests (with coverage)
pnpm test:server         # API tests with coverage; needs the local database
pnpm test:e2e            # Playwright, for the website and the admin app
```

Playwright signs in as the Auth0 test user, which is a moderator, and the admin app's moderation specs save real edits. They must only reach the local API. Testing mode (`NUXT_IS_TESTING_MODE`) always sends queries to `http://127.0.0.1:4000`, and every spec imports `test` from its app's `tests/e2e/fixtures.ts`, which blocks `api.findadoc.jp` and fails the test that called it. A page mock must not match `api.findadoc.jp`: its `route.continue()` would skip that block.

Website lint also checks Tailwind classes against `packages/web-base/assets/css/tailwind.css` with `eslint-plugin-better-tailwindcss`. It fails on a class that has a canonical Tailwind v4 name (`h-5 w-5` is `size-5`), a deprecated or unknown class, conflicting or repeated classes, stray spaces, and classes out of Tailwind's order (component classes such as `btn` first). `pnpm lint:fix` rewrites most of them. A hook class that is not Tailwind goes in the rule's `ignore` list in `apps/web/eslint.config.js`.

Unit tests write a coverage report and fail when the package drops below its Vitest thresholds. The API and MCP bars are higher than the website; `@findadoc/utils` is gated too.

Run one package's task with `--filter`:

```bash
pnpm --filter @findadoc/web test:unit
pnpm --filter @findadoc/utils test:coverage
```

## Documentation Site (`apps/docs`)

This site is built with [Zensical](https://zensical.org/). Install it once in a virtual environment:

```bash
cd apps/docs
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Then, from the repository root, with the virtual environment active:

```bash
pnpm docs                # preview at http://127.0.0.1:8000
pnpm docs:build          # write the site to apps/docs/site
pnpm lint:docs           # check the docs against the monorepo
```

See [Writing Docs](../contributing/docs.md) for when and how to update these pages.
