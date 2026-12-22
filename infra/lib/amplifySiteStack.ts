import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib'
import { CfnApp, CfnBranch, CfnDomain } from 'aws-cdk-lib/aws-amplify'
import { OpenIdConnectProvider, PolicyStatement, Role, WebIdentityPrincipal } from 'aws-cdk-lib/aws-iam'
import { StringParameter } from 'aws-cdk-lib/aws-ssm'
import type { Construct } from 'constructs'
import { amplifyAppIdParameterName } from './environment.js'

export type HeaderRule = { pattern: string, headers: Array<{ key: string, value: string }> }

export interface AmplifySiteStackProps extends StackProps {
    /** The Amplify app name. `.github/scripts/amplify-hosting.sh` finds the app by it. */
    appName: string
    appDescription: string
    branchDescription: string
    domainName: string
    /** Names on `domainName` that serve the production branch. `''` is the apex, `'*'` the wildcard. */
    subdomainPrefixes: string[]
    branchName: string
    /** The workspace package that builds the site, such as `@findadoc/web`. */
    packageName: string
    /** The directory the build writes, from the repository root. */
    outputDirectory: string
    customRules: CfnApp.CustomRuleProperty[]
    /** The app's own header rules. The security headers are added to them for every app. */
    headerRules: HeaderRule[]
    /** A full Content-Security-Policy for every path. Without one, the policy only sets `frame-ancestors`. */
    contentSecurityPolicy?: string
    repository: string
    // The sub claim before :ref:... or :pull_request, as GitHub issues it.
    subjectPrefix: string
    deployRoleName: string
    previewRoleName: string
}

/**
 * Sent with every response of every app. HSTS keeps visitors on HTTPS. The frame rules stop another site from
 * framing the booking, sign-in, and dashboard pages. An app may replace the Content-Security-Policy with a full one.
 */
export const SECURITY_HEADERS = [
    { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
]

/**
 * One web app on Amplify: the app, its production branch, its names on the domain, and the GitHub roles that
 * publish it. Amplify writes the Route 53 records because the zone is in this account. A name that already
 * has a record, such as www, stays on that record: the wildcard does not override it.
 *
 * Publishing happens in GitHub Actions with `CreateDeployment`, so console builds are off. Pull request
 * previews are Amplify branches named `pr-<n>`. Each role may publish only to this app.
 */
export class AmplifySiteStack extends Stack {
    /** The Amplify app name, which also names the app id's SSM parameter. */
    readonly appName: string

    constructor(scope: Construct, id: string, props: AmplifySiteStackProps) {
        super(scope, id, props)
        this.appName = props.appName

        // The preview role may publish and delete every pr-* branch, so production must not be one.
        if (props.branchName.startsWith('pr-')) {
            throw new Error(`branchName ${props.branchName} is reserved for pull request previews`)
        }

        // Construct ids are the CloudFormation logical ids. Changing one replaces the live resource.
        const app = new CfnApp(this, 'WebApp', {
            name: props.appName,
            platform: 'WEB',
            description: props.appDescription,
            buildSpec: amplifyBuildSpec(props.packageName, props.outputDirectory),
            customRules: props.customRules,
            customHeaders: amplifyCustomHeaders(props.headerRules, props.contentSecurityPolicy),
        })

        const branch = new CfnBranch(this, 'ProductionBranch', {
            appId: app.attrAppId,
            branchName: props.branchName,
            stage: 'PRODUCTION',
            enableAutoBuild: false,
            description: props.branchDescription,
        })

        const domain = new CfnDomain(this, 'SiteDomain', {
            appId: app.attrAppId,
            domainName: props.domainName,
            subDomainSettings: props.subdomainPrefixes.map(prefix => ({
                branchName: branch.attrBranchName,
                prefix,
            })),
        })

        const providerArn = OpenIdConnectProvider.fromOpenIdConnectProviderArn(
            this,
            'GithubOidcProvider',
            `arn:aws:iam::${this.account}:oidc-provider/token.actions.githubusercontent.com`,
        ).openIdConnectProviderArn

        const appArn = `arn:aws:amplify:${this.region}:${this.account}:apps/${app.attrAppId}`

        const deployRole = githubWebRole(this, 'DeployRole', {
            providerArn,
            roleName: props.deployRoleName,
            subject: `${props.subjectPrefix}:ref:refs/heads/${props.branchName}`,
            description: `GitHub Actions publish of ${props.repository} to the Amplify production branch`,
        })
        grantAmplifyBranch(deployRole, appArn, props.branchName, false)

        const previewRole = githubWebRole(this, 'PreviewRole', {
            providerArn,
            roleName: props.previewRoleName,
            subject: `${props.subjectPrefix}:pull_request`,
            description: `GitHub Actions Amplify previews for ${props.repository}`,
        })
        grantAmplifyBranch(previewRole, appArn, 'pr-*', true)

        // The API stack reads this to allow the app's origins (amplifyAppIdParameterName).
        new StringParameter(this, 'AmplifyAppIdParameter', {
            parameterName: amplifyAppIdParameterName(props.appName),
            stringValue: app.attrAppId,
            description: `Amplify app id of ${props.appName}`,
        })
        new CfnOutput(this, 'AmplifyAppId', { value: app.attrAppId })
        new CfnOutput(this, 'AmplifyDefaultDomain', { value: app.attrDefaultDomain })
        // Output ids are kept for FindadocWeb, which maps the apex and the wildcard.
        if (props.subdomainPrefixes.includes('')) {
            new CfnOutput(this, 'ApexUrl', { value: `https://${domain.attrDomainName}` })
        }
        if (props.subdomainPrefixes.includes('*')) {
            new CfnOutput(this, 'WildcardName', { value: `*.${domain.attrDomainName}` })
        }
        const namedPrefixes = props.subdomainPrefixes.filter(prefix => prefix !== '' && prefix !== '*')
        if (namedPrefixes.length > 0) {
            new CfnOutput(this, 'SubdomainUrls', {
                value: namedPrefixes.map(prefix => `https://${prefix}.${domain.attrDomainName}`).join(',')
            })
        }
        new CfnOutput(this, 'CertificateRecord', { value: domain.attrCertificateRecord })
        new CfnOutput(this, 'WebDeployRoleArn', { value: deployRole.roleArn })
        new CfnOutput(this, 'WebPreviewRoleArn', { value: previewRole.roleArn })
    }
}

function githubWebRole(scope: Construct, id: string, props: {
    providerArn: string
    roleName: string
    subject: string
    description: string
}): Role {
    return new Role(scope, id, {
        roleName: props.roleName,
        description: props.description,
        maxSessionDuration: Duration.hours(1),
        assumedBy: new WebIdentityPrincipal(props.providerArn, {
            StringEquals: {
                'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com',
                'token.actions.githubusercontent.com:sub': props.subject,
            },
        }),
    })
}

/**
 * Publishing a branch needs the deploy APIs on that branch of this one app. Creating and deleting a branch is
 * only for previews. ListApps has no resource type; the hosting script uses it to find the app by name.
 */
function grantAmplifyBranch(role: Role, appArn: string, branchName: string, manageBranch: boolean): void {
    const branchArn = `${appArn}/branches/${branchName}`

    role.addToPolicy(new PolicyStatement({
        actions: ['amplify:ListApps'],
        resources: ['*'],
    }))
    role.addToPolicy(new PolicyStatement({
        actions: ['amplify:GetApp'],
        resources: [appArn],
    }))
    role.addToPolicy(new PolicyStatement({
        actions: [
            'amplify:GetBranch',
            'amplify:CreateDeployment',
            'amplify:StartDeployment',
            'amplify:GetJob',
            'amplify:ListJobs',
            ...(manageBranch ? ['amplify:CreateBranch', 'amplify:DeleteBranch'] : []),
        ],
        resources: [branchArn, `${branchArn}/*`],
    }))
}

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

/**
 * The build for a console build, which is off: GitHub Actions publishes. Versions follow the repo pin so a
 * console build matches CI. Exported for tests.
 */
export function amplifyBuildSpec(packageName: string, outputDirectory: string): string {
    const nodeVersion = readFileSync(join(repoRoot, '.nvmrc'), 'utf8').trim()
    const rootPackage = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as { packageManager: string }
    const pnpmVersion = rootPackage.packageManager.replace(/^pnpm@/, '')

    return [
        'version: 1',
        'frontend:',
        '  phases:',
        '    preBuild:',
        '      commands:',
        `        - nvm install ${nodeVersion}`,
        `        - nvm use ${nodeVersion}`,
        '        - corepack enable',
        `        - corepack prepare pnpm@${pnpmVersion} --activate`,
        '        - pnpm install --frozen-lockfile',
        '    build:',
        '      commands:',
        '        - export NODE_OPTIONS=--max-old-space-size=4096',
        '        - pnpm --filter @findadoc/graphql build',
        '        - pnpm --filter @findadoc/utils build',
        `        - pnpm --filter ${packageName} build`,
        '  artifacts:',
        `    baseDirectory: ${outputDirectory}`,
        '    files:',
        "      - '**/*'",
    ].join('\n')
}

/** The security headers, with the app's own Content-Security-Policy when it has one. */
export function securityHeaders(contentSecurityPolicy?: string): HeaderRule['headers'] {
    if (contentSecurityPolicy === undefined) {
        return SECURITY_HEADERS
    }
    return SECURITY_HEADERS.map(header => header.key === 'Content-Security-Policy'
        ? { key: header.key, value: contentSecurityPolicy }
        : header)
}

/**
 * Amplify custom headers, as customHttp.yml: the app's rules, then the security headers on every path. The
 * Amplify guide does not say whether a request that matches several patterns gets all of them, so an app's
 * rules must not set a security header key.
 */
export function amplifyCustomHeaders(rules: HeaderRule[], contentSecurityPolicy?: string): string {
    // Values are single-quoted YAML, where a quote is written twice.
    const quoted = (value: string) => `'${value.replaceAll("'", "''")}'`
    const blocks = [...rules, { pattern: '**', headers: securityHeaders(contentSecurityPolicy) }]
    return [
        'customHeaders:',
        ...blocks.flatMap(({ pattern, headers }) => [
            `  - pattern: ${quoted(pattern)}`,
            '    headers:',
            ...headers.flatMap(({ key, value }) => [
                `      - key: ${quoted(key)}`,
                `        value: ${quoted(value)}`,
            ]),
        ]),
    ].join('\n')
}
