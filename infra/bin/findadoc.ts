import { App, Tags } from 'aws-cdk-lib'
import { AlertsStack } from '../lib/alertsStack.js'
import { ApiSecretsStack } from '../lib/apiSecretsStack.js'
import { ApiStack } from '../lib/apiStack.js'
import { DatabaseStack } from '../lib/databaseStack.js'
import { DnsStack } from '../lib/dnsStack.js'
import { EdgeCertificateStack } from '../lib/edgeCertificateStack.js'
import { EmailStack } from '../lib/emailStack.js'
import { McpStack } from '../lib/mcpStack.js'
import {
    API_DATABASE_USER,
    API_HOSTNAMES,
    API_DOMAIN,
    API_SECRETS_REVISION,
    API_STAGING_DOMAIN,
    EDGE_CERTIFICATE_ENV,
    FINDADOC_DOMAIN,
    FINDADOC_ENV,
    FINDADOC_HOSTED_ZONE_ID,
    GITHUB_DEPLOY_ROLE_NAME,
    GITHUB_OIDC_SUBJECT_PREFIX,
    GITHUB_REPOSITORY,
    GITHUB_WEB_DEPLOY_ROLE_NAME,
    GITHUB_WEB_PREVIEW_ROLE_NAME,
    GITHUB_WEB_SITE_DEPLOY_ROLE_NAME,
    GITHUB_WEB_SITE_PREVIEW_ROLE_NAME,
    MCP_DOMAIN,
    MCP_GRAPHQL_ENDPOINT,
    MCP_HOSTNAMES,
    MCP_STAGING_DOMAIN,
    SLACK_ALERTS_CHANNEL_ID,
    SLACK_SUBMISSIONS_CHANNEL_ID,
    SLACK_WORKSPACE_ID,
    UMAMI_COLLECT_URL,
    UMAMI_SCRIPT_URL,
    WEB_CERTIFICATE_NAMES,
    WEB_HOSTNAMES,
    WEB_PREVIEW_DOMAIN,
    WEB_PREVIEW_HOSTNAMES,
    WEB_STAGING_DOMAIN,
} from '../lib/environment.js'
import { GithubDeployStack } from '../lib/githubDeployStack.js'
import { NetworkStack } from '../lib/networkStack.js'
import { OperatorAccessStack } from '../lib/operatorAccessStack.js'
import { StaticSiteStack } from '../lib/staticSiteStack.js'
import { UploadsStack } from '../lib/uploadsStack.js'
import { WebStack } from '../lib/webStack.js'
import { webRoutingFunctionCode } from '../lib/webRouting.js'

const app = new App()

Tags.of(app).add('project', 'findadoc')
Tags.of(app).add('managed-by', 'cdk')

new DnsStack(app, 'FindadocDns', {
    env: FINDADOC_ENV,
    domainName: FINDADOC_DOMAIN,
})

new WebStack(app, 'FindadocWeb', {
    env: FINDADOC_ENV,
    domainName: FINDADOC_DOMAIN,
    branchName: 'main',
    repository: GITHUB_REPOSITORY,
    subjectPrefix: GITHUB_OIDC_SUBJECT_PREFIX,
    deployRoleName: GITHUB_WEB_DEPLOY_ROLE_NAME,
    previewRoleName: GITHUB_WEB_PREVIEW_ROLE_NAME,
})

const network = new NetworkStack(app, 'FindadocNetwork', {
    env: FINDADOC_ENV,
})

const database = new DatabaseStack(app, 'FindadocDatabase', {
    env: FINDADOC_ENV,
    vpc: network.vpc,
    apiDatabaseUser: API_DATABASE_USER,
})

const alerts = new AlertsStack(app, 'FindadocAlerts', {
    env: FINDADOC_ENV,
    slackWorkspaceId: SLACK_WORKSPACE_ID,
    slackChannelId: SLACK_ALERTS_CHANNEL_ID,
    slackSubmissionsChannelId: SLACK_SUBMISSIONS_CHANNEL_ID,
    database: database.instance,
})

const githubDeploy = new GithubDeployStack(app, 'FindadocGithubDeploy', {
    env: FINDADOC_ENV,
    repository: GITHUB_REPOSITORY,
    subjectPrefix: GITHUB_OIDC_SUBJECT_PREFIX,
    branch: 'main',
    roleName: GITHUB_DEPLOY_ROLE_NAME,
    // The CloudFront certificate stack deploys to us-east-1.
    additionalRegions: [EDGE_CERTIFICATE_ENV.region],
})

const edgeCertificates = new EdgeCertificateStack(app, 'FindadocEdgeCertificates', {
    env: EDGE_CERTIFICATE_ENV,
    crossRegionReferences: true,
    hostedZoneId: FINDADOC_HOSTED_ZONE_ID,
    zoneName: FINDADOC_DOMAIN,
    apiDomainNames: [API_STAGING_DOMAIN, API_DOMAIN],
    mcpDomainNames: [MCP_STAGING_DOMAIN, MCP_DOMAIN],
    webDomainNames: WEB_CERTIFICATE_NAMES,
    webPreviewDomainNames: [`*.${WEB_PREVIEW_DOMAIN}`],
})

// The deploy role can use the us-east-1 bootstrap only after this change reaches it.
edgeCertificates.addStackDependency(githubDeploy)

const apiSecrets = new ApiSecretsStack(app, 'FindadocApiSecrets', {
    env: FINDADOC_ENV,
})

const api = new ApiStack(app, 'FindadocApi', {
    env: FINDADOC_ENV,
    crossRegionReferences: true,
    vpc: network.vpc,
    database: database.instance,
    databaseClients: database.clientSecurityGroup,
    apiDatabaseUser: API_DATABASE_USER,
    apiSecret: apiSecrets.secret,
    certificate: edgeCertificates.apiCertificate,
    hostedZoneId: FINDADOC_HOSTED_ZONE_ID,
    zoneName: FINDADOC_DOMAIN,
    apiUrl: `https://${API_STAGING_DOMAIN}`,
    hostnames: API_HOSTNAMES,
    // Production traffic arrives once api.findadoc.jp is on the distribution (#13).
    sentryEnvironment: API_DOMAIN in API_HOSTNAMES ? 'production' : 'staging',
    alerts,
    secretsRevision: API_SECRETS_REVISION,
})

new EmailStack(app, 'FindadocEmail', {
    env: FINDADOC_ENV,
    domainName: FINDADOC_DOMAIN,
    hostedZoneId: FINDADOC_HOSTED_ZONE_ID,
    apiFunction: api.apiFunction,
    alerts,
})

new McpStack(app, 'FindadocMcp', {
    env: FINDADOC_ENV,
    crossRegionReferences: true,
    graphqlEndpoint: MCP_GRAPHQL_ENDPOINT,
    apiSecret: apiSecrets.secret,
    certificate: edgeCertificates.mcpCertificate,
    hostedZoneId: FINDADOC_HOSTED_ZONE_ID,
    zoneName: FINDADOC_DOMAIN,
    hostnames: MCP_HOSTNAMES,
    primaryHostname: MCP_STAGING_DOMAIN,
    alerts,
})

// `pnpm db:prod`: a laptop reaches the private database through a jump host that is stopped when idle.
new OperatorAccessStack(app, 'FindadocOperatorAccess', {
    env: FINDADOC_ENV,
    vpc: network.vpc,
    databaseClients: database.clientSecurityGroup,
    databaseHostname: database.instance.dbInstanceEndpointAddress,
})

new UploadsStack(app, 'FindadocUploads', {
    env: FINDADOC_ENV,
    apiFunction: api.apiFunction,
    purgeFunction: api.purgeFunction,
})

// The site on S3 and CloudFront (#253), next to Amplify until www and the apex switch.
new StaticSiteStack(app, 'FindadocWebSite', {
    env: FINDADOC_ENV,
    crossRegionReferences: true,
    name: 'web',
    description: 'site (www.findadoc.jp)',
    hostnames: WEB_HOSTNAMES,
    siteDomain: WEB_STAGING_DOMAIN,
    certificate: edgeCertificates.webCertificate,
    hostedZoneId: FINDADOC_HOSTED_ZONE_ID,
    zoneName: FINDADOC_DOMAIN,
    routingCode: webRoutingFunctionCode(),
    proxies: [
        { path: '/stats.js', target: UMAMI_SCRIPT_URL },
        { path: '/api/send', target: UMAMI_COLLECT_URL, allowPost: true },
    ],
    deployer: {
        roleName: GITHUB_WEB_SITE_DEPLOY_ROLE_NAME,
        subject: `${GITHUB_OIDC_SUBJECT_PREFIX}:ref:refs/heads/main`,
        description: `GitHub Actions publish of ${GITHUB_REPOSITORY} to the S3 site`,
    },
})

// Pull request previews of the site: pr-<number>-web.preview.findadoc.jp, one distribution for all.
new StaticSiteStack(app, 'FindadocWebPreview', {
    env: FINDADOC_ENV,
    crossRegionReferences: true,
    name: 'web-preview',
    description: 'site previews (pr-<number>-web.preview.findadoc.jp)',
    hostnames: WEB_PREVIEW_HOSTNAMES,
    siteDomain: WEB_PREVIEW_DOMAIN,
    certificate: edgeCertificates.webPreviewCertificate,
    hostedZoneId: FINDADOC_HOSTED_ZONE_ID,
    zoneName: FINDADOC_DOMAIN,
    routingCode: webRoutingFunctionCode({ previewLabel: /^pr-\d+-web$/ }),
    preview: true,
    deployer: {
        roleName: GITHUB_WEB_SITE_PREVIEW_ROLE_NAME,
        subject: `${GITHUB_OIDC_SUBJECT_PREFIX}:pull_request`,
        description: `GitHub Actions previews of ${GITHUB_REPOSITORY} on the S3 preview site`,
        keyPrefix: 'pr-*',
    },
})
