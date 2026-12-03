# Infrastructure

AWS CDK app for the Find a Doc AWS account.

- Account: `677501681118`
- Region: `ap-northeast-1` (Tokyo)
- Domain: `findadoc.jp` (existing Route 53 hosted zone)

## Stacks

| Stack         | What it does                                                                                                 |
| ------------- | ------------------------------------------------------------------------------------------------------------ |
| `FindadocDns` | Looks up the existing `findadoc.jp` hosted zone and exposes it as `hostedZone`. It does not create the zone. |
| `FindadocWeb` | Amplify Hosting app for the site. Associates `findadoc.jp` and `*.findadoc.jp` with the production branch, and lets GitHub Actions publish that branch and pull request previews. |
| `FindadocGithubDeploy` | GitHub OIDC provider and the `findadoc-github-cdk-deploy` role that the Infra workflow assumes. |
| `FindadocNetwork` | VPC with two private dual-stack subnets (`ap-northeast-1a`, `ap-northeast-1c`). No NAT gateway. IPv6 traffic leaves through an egress-only internet gateway. An S3 gateway endpoint reaches the uploads bucket. |
| `FindadocDatabase` | RDS PostgreSQL 17 for the API, plus the `DatabaseClients` security group that may connect to it and a monthly AWS Backup plan. |
| `FindadocAlerts` | SNS topic `findadoc-alarms`, the AWS Chatbot link that posts it to `#alerts` in Slack, and the database alarms. Also SNS topic `findadoc-submissions`, which Chatbot posts to the moderators' submissions channel. |
| `FindadocEdgeCertificates` | **us-east-1.** The ACM certificates for `api-staging`/`api.findadoc.jp`, `mcp-staging`/`mcp.findadoc.jp`, the site (`www-staging`, `www`, and the apex), and `*.preview.findadoc.jp`. CloudFront only accepts certificates from us-east-1. |
| `FindadocWebSite` | The site on S3 and CloudFront (`lib/staticSiteStack.ts`), next to Amplify until `www` and the apex switch. See [Static sites](#static-sites). |
| `FindadocWebPreview` | Pull request previews of the site at `pr-<number>-web.preview.findadoc.jp`, one distribution for every pull request. |
| `FindadocApiSecrets` | The `findadoc/api` secret: `GOOGLE_API_KEY`, `SENTRY_DSN`, and a generated `EDGE_SHARED_SECRET`. |
| `FindadocEmail` | Verifies `findadoc.jp` in Amazon SES, writes the DKIM and MAIL FROM records, and lets the API Lambda send from `noreply@findadoc.jp`. |
| `FindadocApi` | The API Lambda (`findadoc-api`) and its Function URL, the CloudFront distribution and DNS for `api-staging.findadoc.jp`, the migration Lambda that runs on every deploy, the daily booking upload purge (`findadoc-booking-purge`), API alarms, and saved log queries. |
| `FindadocMcp` | The MCP Lambda (`findadoc-mcp`, outside the VPC) behind CloudFront at `mcp-staging.findadoc.jp`, with an error alarm. Its tools call `https://api.findadoc.jp`. |
| `FindadocUploads` | Private S3 bucket. The API Lambda may presign `uploads/*`. The booking purge may delete `uploads/booking/*`. |
| `FindadocOperatorAccess` | The EC2 Instance Connect Endpoint and the `findadoc-db-jump` t4g.nano that `pnpm db:prod` tunnels through to reach the database from a laptop. The host is stopped while nobody is connected. |

## Monthly cost

Prices are Tokyo on-demand list prices. Nothing in these stacks bills by the hour except the database instance, and the jump host while someone is connected.

| Item | Cost / month |
| --- | --- |
| RDS `db.t4g.micro`, single-AZ | $18.25 ($0.025/hour) |
| RDS 20 GB gp3 storage | $2.76 |
| Automated backups (7 days) | $0 up to the 20 GB provisioned, then $0.095/GB |
| Monthly AWS Backup snapshot, kept 6 months | Cents at this size |
| Secrets Manager secret for the master password | $0.40 |
| VPC, subnets, route tables, egress-only and internet gateways, security groups | $0 |
| PostgreSQL logs in CloudWatch, kept 30 days | Inside the 5 GB free allowance |
| SNS topic, AWS Chatbot, and alarms (the first 10 are free) | $0 |
| S3 uploads bucket and the S3 gateway endpoint | $0 while empty. Stored bytes are $0.025/GB-month |
| API, migration, booking purge and MCP Lambdas | $0 inside the always-free 1M requests and 400k GB-seconds |
| EventBridge rule for the daily purge | $0 (scheduled rules are free) |
| `findadoc-booking-purge-failed`, the 11th alarm | $0.10 |
| `findadoc-db-jump` 8 GB gp3 volume | $0.77 |
| `findadoc-db-jump` t4g.nano while running (stops itself 20 minutes after the last connection) | about $0.005 an hour |
| EC2 Instance Connect Endpoint | $0 |
| CloudFront distribution and the viewer-IP CloudFront Function | $0 inside the free 1 TB, 10M requests and 2M function invocations |
| Site and preview buckets, distributions, and routing functions | Cents: S3 holds a few hundred MB, and CloudFront shares the free tier above. Invalidating `/*` once a deploy stays inside the free 1,000 paths a month |
| ACM certificate, Route 53 alias records | $0 |
| Secrets Manager secret `findadoc/api` | $0.40 |
| SES domain, configuration set, and DNS records | $0 while nothing sends, then $0.10 per 1,000 emails |

Not used, on purpose: NAT gateways (about $45/month each), Elastic IPs and public IPv4 addresses ($3.65/month each), VPC interface endpoints (about $7/month each), load balancers, Multi-AZ, Performance Insights, Enhanced Monitoring, and customer-managed KMS keys. The S3 gateway endpoint is free, so it is not one of those. Check `cdk diff` for any of these before merging an infra change.

## Database

- The instance is not publicly accessible, and TLS is required (`rds.force_ssl=1`). Only the `DatabaseClients` security group can reach port 5432.
- The master user is `postgres`. Its password is the `findadoc/database/master` secret. Migrations run as this user.
- The API connects as `findadoc_api` with an IAM auth token, never a password. The migration `20261025010000_rds_api_login_role.sql` creates that role, but only on RDS.
- Recovery: point-in-time restore to any second in the last 7 days, plus monthly snapshots kept for 180 days in the `findadoc-database` backup vault. Single-AZ, so a failed host is a restore of roughly 15-30 minutes.
- Deletion protection is on, and deleting the stack leaves a final snapshot.
- Before a migration that changes the schema, take a manual snapshot in the RDS console.
- People sign in as `findadoc_readonly` or `findadoc_operator`, also with IAM tokens (`20261107090000_rds_operator_roles.sql`). Neither can change the schema or read booking, upload, appointment, membership, user, or audit tables.

## Laptop access (`FindadocOperatorAccess`)

`pnpm db:prod` reaches the database from a laptop. The guide is `apps/docs/docs/development/production-database.md`, and the script is `apps/server/scripts/db/production.ts`.

- An EC2 Instance Connect Endpoint can only forward to ports 22 and 3389, so it cannot reach RDS on 5432 directly. It opens SSH to `findadoc-db-jump`, a t4g.nano in `ap-northeast-1a` with no public address, and SSH forwards `127.0.0.1:15432` to RDS.
- Sign-in is the person's Identity Center session. `pnpm db:prod` pushes a 60-second key with `ec2-instance-connect send-ssh-public-key`, so there is no stored SSH key. The endpoint's security group may only reach the host on 22, and the host only accepts 22 from the endpoint. The host joins `DatabaseClients` for 5432, and `sshd` permits forwarding to the database endpoint only.
- The host is stopped while unused. `pnpm db:prod` starts it, and a systemd timer on the host powers it off after 20 minutes without an SSH connection. `pnpm db:prod` does not stop it, so one person closing a tunnel does not cut off another.
- The AMI is cached in `cdk.context.json`, so a deploy does not replace the host. To update it, delete that entry, run `pnpm --filter @findadoc/infra synth` with a session, and merge. The host is replaced.
- An Instance Connect tunnel lasts at most an hour.
- `availabilityZones` in `NetworkStack` comes from the cached `availability-zones` entry in `cdk.context.json`, so synth needs no credentials.

## Credentials (IAM Identity Center)

The account uses IAM Identity Center. Do not create IAM users or access keys.

Create a profile once:

```bash
aws configure sso --profile findadoc
```

Use the Identity Center start URL and region for the organization, choose account `677501681118`, pick the `AdministratorAccess` permission set, and set the default region to `ap-northeast-1`. The resulting `~/.aws/config` looks like this:

```ini
[profile findadoc]
sso_session = findadoc
sso_account_id = 677501681118
sso_role_name = AdministratorAccess
region = ap-northeast-1

[sso-session findadoc]
sso_start_url = https://findadoc.awsapps.com/start
sso_region = ap-northeast-1
sso_registration_scopes = sso:account:access
```

Sign in when the session expires:

```bash
aws sso login --profile findadoc
export AWS_PROFILE=findadoc
aws sts get-caller-identity
```

The CDK CLI reads `AWS_PROFILE` (or `--profile findadoc`) and uses the Identity Center session directly.

## Bootstrap

Run once per account and region, with a permission set that can create IAM roles:

```bash
pnpm --filter @findadoc/infra cdk bootstrap aws://677501681118/ap-northeast-1
```

## Commands

Run from the repo root, or use `pnpm run <script>` inside `infra/`. Keep `run` before `deploy`: `pnpm deploy` is a built-in pnpm command, not this package's script.

```bash
pnpm --filter @findadoc/infra typecheck
pnpm --filter @findadoc/infra synth
pnpm --filter @findadoc/infra diff
pnpm --filter @findadoc/infra run deploy --all
```

## CI deploys

`.github/workflows/infra.yml` runs `cdk synth` on pull requests, and on pushes to `main` it deploys `FindadocGithubDeploy` first, then `cdk deploy --all`. It runs when `infra/`, `apps/server/`, `packages/graphql/` or `packages/utils/` change. The CI role goes first because it decides which regions' bootstrap roles CI may assume, and `deploy --all` publishes every stack's assets before deploying any stack. CI has no stored AWS keys. The deploy job gets a GitHub OIDC token and assumes `findadoc-github-cdk-deploy`. That role trusts only `main` of `ourjapanlife/findadoc-monorepo`, and it can only assume the CDK bootstrap roles.

`FindadocGithubDeploy` creates that role, so CI cannot create it. Deploy it once locally with an Identity Center session:

```bash
pnpm --filter @findadoc/infra run deploy FindadocGithubDeploy
```

After that, CI deploys every stack, including later changes to `FindadocGithubDeploy`.

## Subdomains

The site is hosted on Amplify. `FindadocWeb` associates `findadoc.jp` and `*.findadoc.jp` with the `main` branch. Amplify provisions the certificate and writes both records, because `findadoc.jp` is a Route 53 zone in this account. The apex record is an alias A record. Deploying this stack replaces the A record that is already on `findadoc.jp`.

`www`, `api`, and `docs` already have records, so those names stay where they are. The wildcard does not override them. Add a name to the Amplify domain when that name should move. `https://*.findadoc.jp` is not a page: a browser cannot open the asterisk. The app has no Git repository connected, and auto-build is off. `.github/workflows/web.yml` builds the site and uploads `apps/web/.output/public`. Sentry, Umami, and the Maps key are Actions secrets on that build (`NUXT_PUBLIC_SENTRY_DSN`, `NUXT_PUBLIC_SENTRY_ENVIRONMENT`, `NUXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE`, `NUXT_PUBLIC_UMAMI_URL`, `NUXT_PUBLIC_UMAMI_SITE_ID`, `GOOGLE_MAPS_API_KEY`). `nuxi generate` writes them into the static files, so an Amplify environment variable is not read. A pull request sets `NUXT_SKIP_DIRECTORY_PRERENDER`, so that preview does not generate clinic, doctor, hub, and facet HTML. The `main` publish does not set it. Marketing pages are generated either way. The Playwright workflow does not set the flag.

## Previews

Previews move to CloudFront when `WEB_HOSTING` is `cloudfront`. See [Static sites](#static-sites). Until then:

A pull request that changes the site publishes an Amplify branch named `pr-<number>`. The URL is `https://pr-<number>.<default-domain>`, on `amplifyapp.com`. It is not a `findadoc.jp` name: `*.findadoc.jp` serves the production branch, and a preview hostname there would be the live site. The API allows that preview origin, and `https://main.<app-id>.amplifyapp.com`, so the page can read `https://api.findadoc.jp`.

The preview role can publish and delete only `pr-*` branches. Closing the pull request deletes that branch. Deploy `FindadocWeb` once so `findadoc-github-web-preview` exists; until then the Web workflow cannot assume it.

The pull request comment is replaced on each publish. It shows the preview URL, then mobile Lighthouse scores for the homepage: performance, accessibility, best practices, and SEO. Under those it shows first contentful paint, largest contentful paint, total blocking time, cumulative layout shift, and speed index, each beside the same run of `https://www.findadoc.jp`. A lower timing is the faster one. The three largest savings opportunities are listed, and the HTML reports are attached to the workflow run.

## Static sites

Amplify cannot give each app its own distribution or hold many clinic domains, so the web apps move to S3 and CloudFront (#253). `StaticSiteStack` (`lib/staticSiteStack.ts`) is one site. Every later app (book, clinic sites, app, admin) is another instance of it.

- A private bucket that only CloudFront reads, through origin access control. CloudFront may also list it, so a missing file is a 404 and not a 403.
- A CloudFront Function picks the file for each path, as Amplify's custom rules do (`lib/webRouting.ts`). `/` is `index.html`, `/about` is `about.html`, the client-only pages (`/search`, `/book/*`, `/clinic-dashboard/*`, and the rest in `apps/web/public/_redirects`) are `/200.html`, and clinic and doctor URLs in locales that do not generate them are `/200.html` too. A trailing slash redirects to the slashless URL. Anything else that is missing is `/404.html` with status 404. `infra/__tests__/webRouting.test.ts` runs the function against every app-shell rule in `_redirects`.
- `/stats.js` and `/api/send` go to Umami as their own behaviors. Umami gets the user agent, the content type, and the viewer address in `X-Forwarded-For`. No cookies.
- `/_nuxt/*` is cached for a year (`immutable`). Every other file is uploaded with `max-age=0, s-maxage=31536000`: browsers ask each time, and CloudFront keeps the file until the deploy invalidates `/*`.
- HSTS (two years, subdomains), `nosniff`, `strict-origin-when-cross-origin`, same-origin framing, and a `Permissions-Policy` that keeps geolocation for Near me. Previews also send `X-Robots-Tag: noindex`.
- The deploy role can sync only that bucket, invalidate only that distribution, and read the site's SSM parameters (`/findadoc/static-sites/<name>/`). The preview role is limited to `pr-*` keys.

`.github/scripts/static-site.sh` publishes a build: new hashed files, then every other file (deleting pages the build no longer has), then the invalidation, then the old hashed files. A tab still open on the old build that asks for a deleted chunk gets a 404, and Nuxt reloads the page.

### Previews

Each app gets one preview distribution, not one per pull request. `pr-<number>-<app>.preview.findadoc.jp` (`pr-123-web`) is served from the `pr-123-web/` prefix of that app's preview bucket. A hostname that does not match is a 404. Closing the pull request deletes the prefix, and anything left behind expires after 30 days. The API allows `https://pr-<number>-<app>.preview.findadoc.jp` (`apps/server/src/apiCors.ts`). A preview has no `404.html` at the bucket root, so its misses show S3's plain 404. A preview on CloudFront runs the same routing function as production, which Amplify previews cannot.

### Switching

The publish is behind the `WEB_HOSTING` repository variable. Until it is `cloudfront`, the Web workflow publishes to Amplify as before. Then `main` publishes to both, because the wildcard `*.findadoc.jp` (clinic hostnames) stays on the Amplify build until the clinic sites app exists, and pull requests publish to the preview distribution instead of Amplify.

1. Merge the stacks with `www-staging.findadoc.jp` and `*.preview.findadoc.jp` at `dns` in `lib/environment.ts`. Those names move off the Amplify wildcard, which served the live site on them. Nothing else changes.
2. Change both to `live`, and merge.
3. Add `https://www-staging.findadoc.jp` and `https://*.preview.findadoc.jp` to the Auth0 application's allowed callback, logout, and web origin URLs. Then set `WEB_HOSTING` to `cloudfront` and run the Web workflow on `main`.
4. Check `https://www-staging.findadoc.jp`: the homepage, an English and a Japanese clinic page, a Chinese clinic page (rendered in the browser), `/search`, `/book/<id>`, `/clinic-dashboard`, an unknown path (404), `/about/` (redirect), sign-in, `/stats.js`, a POST to `/api/send`, the response headers, and Lighthouse against `www`.
5. Move `www` and then the apex in their own pull request. `www` has an alias record that predates CDK, and the apex is held by `FindadocWeb`'s domain association, so both are still served by Amplify's distribution, and CloudFront refuses a name that another distribution serves. Plan that move with AWS's procedure for moving an alternate domain name between distributions, and keep the Amplify site until the switch is checked.
6. Amplify stays for the wildcard. When the clinic sites app has its own `StaticSiteStack`, remove `FindadocWeb`, the Amplify steps in the Web workflows, `amplify-hosting.sh`, and `AMPLIFY_BRANCH` in `apps/server/src/apiCors.ts`.

## Context lookups

`HostedZone.fromLookup` calls Route 53 on the first synth and caches the zone in `cdk.context.json`. Commit that file. Later synths, including CI, then read the cached zone instead of calling AWS. Delete the entry with `pnpm cdk context --reset <key>` if the zone is ever recreated.

## Alarms in Slack

Alarms go to the `findadoc-alarms` SNS topic. AWS Chatbot (now called Amazon Q Developer in chat applications) posts that topic to `#alerts` in the findadoc Slack workspace. The workspace and channel IDs are in `lib/environment.ts`. Each alarm posts when it fires and again when it recovers. The channel is read-only: it can show alarm details, but nobody can change AWS from Slack.

Once per workspace, before the first deploy of `FindadocAlerts`, a Slack workspace admin must authorize Chatbot. CloudFormation cannot do this step.

1. In the AWS console for account `677501681118`, open **Amazon Q Developer in chat applications**.
2. Choose **Configure new client**, then **Slack**, and approve the findadoc workspace.
3. In Slack, invite the app to the channel: `/invite @Amazon Q` in `#alerts`.
4. Invite it to the submissions channel too (`SLACK_SUBMISSIONS_CHANNEL_ID`, `C068VQ0CA59`). Chatbot cannot post to a channel it is not in.

### New submissions in Slack

The API publishes one message to `findadoc-submissions` for each new directory submission, and Chatbot posts it to the submissions channel (`apps/server/src/submissions/slackNotice.ts`). `FindadocApi` grants the function `sns:Publish` on that topic and sets `SUBMISSIONS_TOPIC_ARN`. The API reaches SNS through its dual-stack endpoint, because the VPC has no IPv4 NAT. That is also why it cannot call a Slack webhook: `hooks.slack.com` has no IPv6 address. The message holds a link to the submission in moderation and nothing the visitor typed. Local runs and CI leave `SUBMISSIONS_TOPIC_ARN` unset and send nothing. A failed publish is logged and does not fail the submission.

| Alarm | Fires when |
| --- | --- |
| `findadoc-database-free-storage-low` | RDS has less than 2 GB free |
| `findadoc-database-cpu-high` | RDS CPU is above 80% for 15 minutes |
| `findadoc-database-surplus-credits-charged` | RDS is billed for CPU surplus credits (the t4g burst baseline was exceeded) |

To check the Slack link after a deploy, force an alarm into ALARM. It returns to OK on the next evaluation:

```bash
aws cloudwatch set-alarm-state --alarm-name findadoc-database-cpu-high --state-value ALARM --state-reason "Testing the Slack link"
```

## API

`FindadocApi` runs `apps/server/src/lambda.ts`, bundled with esbuild, as `findadoc-api`. The function is arm64 with Node 24 and 1 GB. It sits in the private subnets and reaches Auth0, Google Places and Sentry over IPv6. It connects to RDS as `findadoc_api` with an IAM token. CloudFront serves it at `api-staging.findadoc.jp`, with caching off. The managed `AllViewerExceptHostHeader` origin request policy forwards every viewer header but Host, plus CloudFront's viewer location headers. A CloudFront Function drops every cookie (the API reads none), adds the viewer IP and copies `CloudFront-Viewer-Country` to `x-findadoc-viewer-country`, and the origin adds `x-findadoc-edge`. Rate limits and Places quotas count people, not CloudFront edges, and booking is refused outside Japan (`apps/server/docs/booking-access.md`). `api.findadoc.jp` moves at the cutover (#13).

There is no reserved concurrency. A new account can have a total Lambda concurrency of 10, and reserving any of it can fail the deploy. `findadoc-api-throttles` reports when the account limit is reached.

Every deploy of `FindadocApi` first runs `findadoc-db-migrate` (`apps/server/src/lambdaMigrate.ts`), a CDK trigger in the VPC. It applies pending migrations as the master user. If a migration fails, the deploy fails and the API function does not change. A site build does not migrate.

`20261027143000_showcase_clinic_site.sql` is one of those files. It inserts the multilingual online clinic page and sets `clinic_sites.facility_id` to `c32c316a-a368-499b-abaf-c5c973cb67e5` when that facilities row already exists. On RDS it also grants `findadoc_api` a row policy on the clinic-site tables, which were created after the first policy migration.

### One-time setup before the first deploy

1. An admin bootstraps us-east-1 once with an Identity Center session:

   ```bash
   pnpm --filter @findadoc/infra cdk bootstrap aws://677501681118/us-east-1
   ```

   CI can then deploy there. `FindadocGithubDeploy` lets the deploy role assume the us-east-1 bootstrap roles, and `FindadocEdgeCertificates` waits for that change.
2. After the first deploy, open the `findadoc/api` secret in Secrets Manager. Fill in `GOOGLE_API_KEY` and `SENTRY_DSN`, and leave `EDGE_SHARED_SECRET` as generated. Then bump `API_SECRETS_REVISION` in `lib/environment.ts` and merge, so the function reads the new values.

### API alarms (Slack `#alerts`)

| Alarm | Fires when |
| --- | --- |
| `findadoc-api-errors` | more than 5 Lambda errors in 5 minutes |
| `findadoc-api-p95-duration` | p95 duration above 3 s for 15 minutes |
| `findadoc-api-throttles` | any throttled request |
| `findadoc-api-search-failures` | a facility or professional search fails on the server (metric filter on `searchFailed` in the request log) |
| `findadoc-booking-purge-failed` | the daily booking upload purge threw in the last 25 hours: it failed, or left an upload past `retain_until` |

### Booking upload purge

`findadoc-booking-purge` (`apps/server/src/lambdaPurge.ts`) deletes booking uploads past `retain_until`, and stale uploads that never reached a submission (#159). The rule `findadoc-booking-purge-daily` invokes it at 18:00 UTC (03:00 JST). It runs in the private subnets as `findadoc_api` with an IAM token, like the API, and `FindadocUploads` lets it `s3:DeleteObject` on `uploads/booking/*` only. The migration trigger runs before it changes. Logs in `/aws/lambda/findadoc-booking-purge` are one line of counts per run, never an upload id, key, or file name. The rules are in `apps/server/docs/booking-retention.md`.

Saved Logs Insights queries for `/aws/lambda/findadoc-api`: `findadoc/api/slow-operations`, `findadoc/api/errors-by-operation`, `findadoc/api/failed-searches`.

## Uploads

`FindadocUploads` is a private bucket for clinic images, and later for documents such as insurance scans (#12). The site stays on Amplify. This bucket is not a website, and objects are never public.

- The bucket `findadoc-uploads-677501681118` blocks public access, encrypts with SSE-S3, disables ACLs, and denies any request that is not TLS. CloudFormation has no resource for the account-level setting, so turn that on once before the first upload:

  ```bash
  aws s3control put-public-access-block --profile findadoc --account-id 677501681118 \
    --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  ```

  Deleting this stack does not change that account setting. The bucket block stays either way.
- The API role may `s3:PutObject` and `s3:GetObject` on `uploads/*` only. A browser uploads or downloads with a presigned URL signed by that role. There is no access key.
- The `findadoc-booking-purge` role may `s3:DeleteObject` on `uploads/booking/*` only. It cannot read a file.
- `STORAGE_BACKEND=s3`, `S3_BUCKET`, and `S3_REGION` are set on `findadoc-api` and `findadoc-booking-purge` so clinic booking can store insurance uploads under `uploads/booking/*`. Local development leaves the variables unset and uses the API’s `/dev-uploads/*` path instead.
- An incomplete multipart upload is aborted after 7 days.
- CORS allows `PUT` and `GET` from the site, clinic hostnames, previews (Amplify and `*.preview.findadoc.jp`), and localhost. The signature is what authorizes the call.

The API reaches S3 through the gateway endpoint on `FindadocNetwork`, so a later feature can read and write without a NAT gateway. Signing a URL does not call S3.

## Hostnames on CloudFront

Every `*.findadoc.jp` name without its own Route 53 record resolves to the Amplify wildcard (`FindadocWeb`). CloudFront refuses to add a hostname whose DNS points at another distribution ("One or more aliases specified for the distribution includes an incorrectly configured DNS record that points to another CloudFront distribution"). So, as AWS documents for this error, a new hostname goes on in two deploys. Its state in `API_HOSTNAMES`, `MCP_HOSTNAMES`, `WEB_HOSTNAMES`, or `WEB_PREVIEW_HOSTNAMES` (`lib/environment.ts`) says which step it is at:

1. `dns`: only its A and AAAA records, pointing at our distribution. Merge, and let it deploy.
2. `live`: the records, plus the hostname and certificate on the distribution.

`alias` puts a hostname on the distribution without records. It is for `api.findadoc.jp`, whose records predate CDK and move by hand at the cutover.

## MCP

`FindadocMcp` runs `apps/mcp/src/lambda.ts` as `findadoc-mcp`, an arm64 Node 24 function with 512 MB, behind CloudFront at `mcp-staging.findadoc.jp`. It uses the same CloudFront setup as the API (`lib/functionUrlEdge.ts`). MCP is on `/mcp`, the REST routes for ChatGPT Actions are under `/api`, and the spec is at `/openapi.yaml`. The function has no database and runs outside the VPC. `findadoc-mcp-errors` posts to Slack `#alerts`. `mcp.findadoc.jp` moves at the cutover (#13).

## Email

`FindadocEmail` verifies `findadoc.jp` in Amazon SES so the API can send from `noreply@findadoc.jp`. The apex MX already points at Google (`smtp.google.com`). This stack does not change it, and it does not change the apex TXT record (Google site verification). Google keeps receiving mail sent to `@findadoc.jp`.

- Easy DKIM. The stack writes the three DKIM CNAME records into the existing hosted zone.
- MAIL FROM is `mail.findadoc.jp`. The stack writes that name's MX and SPF records. `https://mail.findadoc.jp` still opens the site, because the Amplify wildcard still owns the A and AAAA records. The new MX and TXT are only for SES.
- DMARC is `_dmarc.findadoc.jp`, `p=none`, with aggregate reports to `dev-admin@findadoc.jp`. It only monitors. Google Workspace also sends as `@findadoc.jp`, and the apex has no Google SPF or DKIM yet, so `quarantine` or `reject` would block that mail. Add those first, then tighten the policy.
- The configuration set `findadoc` requires TLS, publishes reputation metrics, and adds bounces and complaints to the account suppression list. Feedback is not forwarded to `noreply@`, which is not a mailbox we read.
- The API role may `ses:SendEmail` and `ses:SendRawEmail` for this identity and this configuration set only. There is no access key.
- `SES_FROM_ADDRESS`, `SES_CONFIGURATION_SET`, and `SES_REGION` are set on `findadoc-api`. A booking sends a confirmation to the email on the request, and a short notice to a doctor linked on that clinic when the professional has an email. Without `SES_FROM_ADDRESS` the API logs the message metadata and does not send.

A new SES account can send only to verified addresses until AWS enables production access. CloudFormation cannot request that. In the SES console for `ap-northeast-1`, open the account dashboard and request production access.

The API Lambda has no IPv4 route to the internet. A sender has to call the dual-stack endpoint `https://email.ap-northeast-1.api.aws`. `email.ap-northeast-1.amazonaws.com` is IPv4-only and will not connect from this VPC.

| Alarm | Fires when |
| --- | --- |
| `findadoc-email-bounce-rate` | the configuration set's bounce rate is above 5% |
| `findadoc-email-complaint-rate` | the configuration set's complaint rate is above 0.1% |

Both post to Slack `#alerts`. They stay quiet until SES publishes reputation data. With the alarms already on the database, API, and MCP, these two use the last of the 10 free alarms. `findadoc-booking-purge-failed` is the 11th, at $0.10 a month.

## Cutover (#13)

The API moved from DigitalOcean and Supabase to AWS on <cutover date>. The data was copied once with `findadoc-db-copy`, and every table matched by row count and content before commit. `api.findadoc.jp` then moved with one Route 53 change batch. DigitalOcean, Grafana Cloud and the Supabase project have since been shut down, and the copy tool was removed. Its code and the full runbook are in the git history: #106 and #107.

`api.findadoc.jp`'s A and AAAA records still predate CDK. They are aliases to the API distribution, and `API_HOSTNAMES` lists the name as `alias`. To bring them into CDK, delete them and change the state to `live` in the same maintenance window.
