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

// The AWS API serves api-staging first. api.findadoc.jp moves at the cutover.
export const API_STAGING_DOMAIN = 'api-staging.findadoc.jp'
export const API_DOMAIN = 'api.findadoc.jp'

// Amplify apps whose `main` and `pr-<n>` branches may call the API from a browser (AMPLIFY_APP_IDS).
// Each is an AmplifyAppId stack output: d3o8dt1mgc3ta1 is findadoc-web (FindadocWeb), and
// d3pey48152keu7 is findadoc-admin (FindadocAdmin). A new web app adds its id here: findadoc-clinics
// (FindadocClinics) joins after its first deploy prints the id.
// A plain list, not a cross-stack reference, so a stack can change without an export in use.
export const API_AMPLIFY_APP_IDS = ['d3o8dt1mgc3ta1', 'd3pey48152keu7']

// The MCP server serves mcp-staging first. mcp.findadoc.jp moves at the cutover.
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
 * The cutover adds [API_DOMAIN]: 'alias' here, which also reports the API to Sentry
 * as production, and [MCP_DOMAIN]: 'dns' then 'live' below. See "Cutover" in the README.
 */
export type HostnameState = 'dns' | 'live' | 'alias'

export const API_HOSTNAMES: Record<string, HostnameState> = {
    [API_STAGING_DOMAIN]: 'live',
    // Cutover: CloudFront answers api.findadoc.jp. Its records predate CDK and move by hand.
    [API_DOMAIN]: 'alias',
}

export const MCP_HOSTNAMES: Record<string, HostnameState> = {
    [MCP_STAGING_DOMAIN]: 'live',
    [MCP_DOMAIN]: 'live',
}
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

// .github/workflows/admin.yml assumes these roles by name.
export const GITHUB_ADMIN_DEPLOY_ROLE_NAME = 'findadoc-github-admin-deploy'
export const GITHUB_ADMIN_PREVIEW_ROLE_NAME = 'findadoc-github-admin-preview'

// .github/workflows/clinics.yml assumes these roles by name.
export const GITHUB_CLINICS_DEPLOY_ROLE_NAME = 'findadoc-github-clinics-deploy'
export const GITHUB_CLINICS_PREVIEW_ROLE_NAME = 'findadoc-github-clinics-preview'

// The API connects to RDS as this login role with an IAM auth token, never a password.
// The migration that creates it runs only on RDS, where the rds_iam role exists.
export const API_DATABASE_USER = 'findadoc_api'

// Alarms post to #alerts in the findadoc Slack workspace through AWS Chatbot.
export const SLACK_WORKSPACE_ID = 'T0259MW3JAX'
export const SLACK_ALERTS_CHANNEL_ID = 'C0CC371TLMS'
// New directory submissions post to #new-submission, so moderators see them without opening the site.
export const SLACK_SUBMISSIONS_CHANNEL_ID = 'C0CNT8ULUDN'
