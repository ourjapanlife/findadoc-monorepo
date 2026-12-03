import type { Environment } from 'aws-cdk-lib'

export const FINDADOC_ENV = {
    account: '677501681118',
    region: 'ap-northeast-1',
} as const satisfies Environment

export const FINDADOC_DOMAIN = 'findadoc.jp'

// The existing Route 53 zone, also cached in cdk.context.json. Named here so stacks
// outside ap-northeast-1 (the us-east-1 certificate) need no lookup.
export const FINDADOC_HOSTED_ZONE_ID = 'Z02936621Z4BCXTP4RWL0'

// CloudFront only accepts certificates from us-east-1.
export const EDGE_CERTIFICATE_ENV = {
    account: '677501681118',
    region: 'us-east-1',
} as const satisfies Environment

// The AWS API serves api-staging first. api.findadoc.jp moves at the cutover (#13).
export const API_STAGING_DOMAIN = 'api-staging.findadoc.jp'
export const API_DOMAIN = 'api.findadoc.jp'

// The MCP server serves mcp-staging first. mcp.findadoc.jp moves at the cutover (#13).
export const MCP_STAGING_DOMAIN = 'mcp-staging.findadoc.jp'
export const MCP_DOMAIN = 'mcp.findadoc.jp'

/**
 * How each hostname is attached to its CloudFront distribution.
 *
 * CloudFront refuses a hostname while that name's DNS resolves to another distribution, and
 * every *.findadoc.jp name without its own record resolves to the Amplify wildcard (FindadocWeb).
 * So a new hostname goes on in two deploys, as AWS documents for this error:
 * - 'dns': only its Route 53 A and AAAA records, pointing at our distribution
 * - 'live': the records, plus the hostname and certificate on the distribution
 * Merge 'dns', let it deploy, then change it to 'live'.
 * - 'alias': the hostname on the distribution without records, for a name whose records live
 *   outside CDK (api.findadoc.jp, switched by hand at the cutover)
 *
 * The cutover (#13) adds [API_DOMAIN]: 'alias' here, which also reports the API to Sentry
 * as production, and [MCP_DOMAIN]: 'dns' then 'live' below. See "Cutover" in the README.
 */
export type HostnameState = 'dns' | 'live' | 'alias'

export const API_HOSTNAMES: Record<string, HostnameState> = {
    [API_STAGING_DOMAIN]: 'live',
    // Cutover (#13): CloudFront answers api.findadoc.jp. Its records predate CDK and move by hand.
    [API_DOMAIN]: 'alias',
}

export const MCP_HOSTNAMES: Record<string, HostnameState> = {
    [MCP_STAGING_DOMAIN]: 'live',
    [MCP_DOMAIN]: 'live',
}

// The static site on S3 and CloudFront (#253) is checked on www-staging before www and the apex
// move from Amplify. The wildcard *.findadoc.jp (clinic hostnames) stays on Amplify until the
// clinic sites app exists. See "Static sites" in the README for the order of the switch.
export const WEB_STAGING_DOMAIN = 'www-staging.findadoc.jp'
export const WEB_DOMAIN = 'www.findadoc.jp'

// Names on the certificate. Being on it changes no traffic; WEB_HOSTNAMES does.
export const WEB_CERTIFICATE_NAMES = [WEB_STAGING_DOMAIN, WEB_DOMAIN, FINDADOC_DOMAIN]

export const WEB_HOSTNAMES: Record<string, HostnameState> = {
    [WEB_STAGING_DOMAIN]: 'dns',
}

// One preview distribution for the site: pr-<number>-web.preview.findadoc.jp. A later app adds its
// own preview stack under the same wildcard, with its own label (pr-<number>-book).
export const WEB_PREVIEW_DOMAIN = 'preview.findadoc.jp'
export const WEB_PREVIEW_HOSTNAMES: Record<string, HostnameState> = {
    [`*.${WEB_PREVIEW_DOMAIN}`]: 'dns',
}

// The Umami proxy paths the page loads (apps/web/utils/nuxt/umamiProxy.ts), same upstreams as Amplify.
export const UMAMI_SCRIPT_URL = 'https://cloud.umami.is/script.js'
export const UMAMI_COLLECT_URL = 'https://gateway.umami.is/api/send'

// The MCP tools read the live directory. After the cutover this is the AWS API.
export const MCP_GRAPHQL_ENDPOINT = 'https://api.findadoc.jp'

// CloudFormation reads the findadoc/api secret only when the function changes. After
// editing a value in Secrets Manager, bump this so the next deploy picks it up.
export const API_SECRETS_REVISION = '2'

export const GITHUB_REPOSITORY = 'ourjapanlife/findadoc-monorepo'

// The repository uses GitHub's immutable OIDC subject, which names the owner and
// repository by ID as well as by name. Check it with
// gh api repos/ourjapanlife/findadoc-monorepo/actions/oidc/customization/sub
export const GITHUB_OIDC_SUBJECT_PREFIX = 'repo:ourjapanlife@85821867/findadoc-monorepo@1371540064'

// The deploy workflow assumes this role by name.
export const GITHUB_DEPLOY_ROLE_NAME = 'findadoc-github-cdk-deploy'

// .github/workflows/web.yml assumes these roles by name.
export const GITHUB_WEB_DEPLOY_ROLE_NAME = 'findadoc-github-web-deploy'
export const GITHUB_WEB_PREVIEW_ROLE_NAME = 'findadoc-github-web-preview'

// .github/workflows/web.yml assumes these for the S3 and CloudFront site (#253).
export const GITHUB_WEB_SITE_DEPLOY_ROLE_NAME = 'findadoc-github-web-site-deploy'
export const GITHUB_WEB_SITE_PREVIEW_ROLE_NAME = 'findadoc-github-web-site-preview'

// The API connects to RDS as this login role with an IAM auth token, never a password.
// The migration that creates it runs only on RDS, where the rds_iam role exists.
export const API_DATABASE_USER = 'findadoc_api'

// Alarms post to #alerts in the findadoc Slack workspace through AWS Chatbot.
export const SLACK_WORKSPACE_ID = 'T0259MW3JAX'
export const SLACK_ALERTS_CHANNEL_ID = 'C0CC371TLMS'
// New directory submissions post here, so moderators see them without opening the site.
export const SLACK_SUBMISSIONS_CHANNEL_ID = 'C068VQ0CA59'
