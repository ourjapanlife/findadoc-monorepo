import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib'
import { CfnApp, CfnBranch, CfnDomain } from 'aws-cdk-lib/aws-amplify'
import { OpenIdConnectProvider, PolicyStatement, Role, WebIdentityPrincipal } from 'aws-cdk-lib/aws-iam'
import type { Construct } from 'constructs'

export interface WebStackProps extends StackProps {
    domainName: string
    branchName: string
    repository: string
    // The sub claim before :ref:... or :pull_request, as GitHub issues it.
    subjectPrefix: string
    deployRoleName: string
    previewRoleName: string
}

// Every site locale but the default, as in packages/web-base/i18n/localeList.ts.
// `test/siteRules.test.ts` checks the two match.
export const PREFIXED_LOCALES = [
    'ja-JP', 'zh-CN', 'vi-VN', 'ko-KR', 'tl-PH', 'ne-NP', 'id-ID', 'pt-BR', 'fr-FR', 'ru-RU', 'de-DE', 'it-IT'
]
// Client routes that `nuxi generate` does not write, in every locale. Same set as apps/web/public/_redirects.
// `search` is not one: generate writes it in every locale, and a rewrite here would win over that file.
// Client-only pages, in every locale. A tree (`login/…`) is one regular expression in `clientTreeRule`.
const CLIENT_PATHS = ['login', 'my-page', 'book', 'dashboard', 'clinic-dashboard']
const CLIENT_TREES = ['u', 'login', 'my-page', 'book', 'clinic-dashboard']

/**
 * The app shell for any path under a client tree, in any locale, except a path that ends in `.md`. Amplify
 * applies a `200` rewrite before a `404-200` rule whatever their order, so a `<*>` tree rule would serve the
 * shell for `/login/x.md`. The lookahead is the form AWS's own SPA example uses.
 */
function clientTreeRule(): { source: string, target: string, status: string } {
    const locales = PREFIXED_LOCALES.join('|')
    const trees = CLIENT_TREES.join('|')
    return {
        source: `</^(\\/(${locales}))?\\/(${trees})\\/(?!.*\\.md$).*$/>`,
        target: '/200.html',
        status: '200',
    }
}

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

// Hosts the site on Amplify. The apex and the wildcard are names on the
// existing findadoc.jp zone. Amplify writes those Route 53 records because
// the zone is in this account. The apex is an alias A record, and that write
// replaces the A record already on findadoc.jp. A deeper name that already
// has a record, such as www, stays on that record: the wildcard does not
// override it.
//
// Pull request previews are separate Amplify branches. They are not names
// under findadoc.jp, because the wildcard serves the production branch.
export class WebStack extends Stack {
    constructor(scope: Construct, id: string, props: WebStackProps) {
        super(scope, id, props)

        const app = new CfnApp(this, 'WebApp', {
            name: 'findadoc-web',
            platform: 'WEB',
            description: 'findadoc.jp site',
            buildSpec: siteBuildSpec(),
            customRules: siteRules(props.domainName),
            customHeaders: siteHeaders(),
        })

        const branch = new CfnBranch(this, 'ProductionBranch', {
            appId: app.attrAppId,
            branchName: props.branchName,
            stage: 'PRODUCTION',
            enableAutoBuild: false,
            description: 'Production site',
        })

        const domain = new CfnDomain(this, 'SiteDomain', {
            appId: app.attrAppId,
            domainName: props.domainName,
            // An empty prefix is the apex. The wildcard does not include it,
            // and a browser cannot open https://*.findadoc.jp.
            subDomainSettings: [
                {
                    branchName: branch.attrBranchName,
                    prefix: '',
                },
                {
                    branchName: branch.attrBranchName,
                    prefix: '*',
                },
            ],
        })

        const providerArn = OpenIdConnectProvider.fromOpenIdConnectProviderArn(
            this,
            'GithubOidcProvider',
            `arn:aws:iam::${this.account}:oidc-provider/token.actions.githubusercontent.com`,
        ).openIdConnectProviderArn

        const deployRole = githubWebRole(this, 'DeployRole', {
            providerArn,
            roleName: props.deployRoleName,
            subject: `${props.subjectPrefix}:ref:refs/heads/${props.branchName}`,
            description: `GitHub Actions publish of ${props.repository} to the Amplify production branch`,
        })
        grantAmplifyBranch(deployRole, this, props.branchName, false)

        const previewRole = githubWebRole(this, 'PreviewRole', {
            providerArn,
            roleName: props.previewRoleName,
            subject: `${props.subjectPrefix}:pull_request`,
            description: `GitHub Actions Amplify previews for ${props.repository}`,
        })
        grantAmplifyBranch(previewRole, this, 'pr-*', true)

        new CfnOutput(this, 'AmplifyAppId', { value: app.attrAppId })
        new CfnOutput(this, 'AmplifyDefaultDomain', { value: app.attrDefaultDomain })
        new CfnOutput(this, 'ApexUrl', { value: `https://${domain.attrDomainName}` })
        new CfnOutput(this, 'WildcardName', { value: `*.${domain.attrDomainName}` })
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

// Publishing a branch needs the deploy APIs on that branch. Creating and
// deleting a branch is only for previews. ListApps has no resource type.
function grantAmplifyBranch(role: Role, stack: Stack, branchName: string, manageBranch: boolean): void {
    const appArn = `arn:aws:amplify:${stack.region}:${stack.account}:apps/*`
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

// `nuxi generate` writes index.html under apps/web/.output/public.
// Versions follow the repo pin so a console build matches CI.
function siteBuildSpec(): string {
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
        '        - pnpm --filter @findadoc/web build',
        '  artifacts:',
        '    baseDirectory: apps/web/.output/public',
        '    files:',
        "      - '**/*'",
    ].join('\n')
}

/** Any path that ends in `.md`, in Amplify's `</regex/>` source form. */
export const MISSING_MARKDOWN_SOURCE = '</^.*\\.md$/>'

/**
 * Amplify rules, first match wins. Exported for `test/siteRules.test.ts`.
 *
 * Amplify serves `/tokyo` from `tokyo.html` itself, before any rule, so pages need no rewrite. A path
 * with no file gets a 301 to the slashed path, which the Web workflow fills with a redirect to `/tokyo`
 * for every real page (`writeSlashRedirects`). A miss after that reaches the last rules.
 *
 * The apex answers with a 301 to `www`. A domain source takes no path: Amplify ignores a rule that has one,
 * and appends the request path to the target itself. Clinic hostnames (`{slug}.findadoc.jp`) do not match it.
 */
export function siteRules(domainName = 'findadoc.jp'): CfnApp.CustomRuleProperty[] {
    const rewrite = (locales: string[], paths: string[]) => ['', ...locales].flatMap(locale => {
        const root = locale === '' ? '' : `/${locale}`
        return paths.map(path => ({
            source: `${root}/${path}`,
            target: '/200.html',
            status: '200',
        }))
    })
    const clientRules = [...rewrite(PREFIXED_LOCALES, CLIENT_PATHS), clientTreeRule()]

    return [
        { source: `https://${domainName}`, target: `https://www.${domainName}`, status: '301' },
        { source: '/stats.js', target: 'https://cloud.umami.is/script.js', status: '200' },
        { source: '/api/send', target: 'https://gateway.umami.is/api/send', status: '200' },
        // A missing markdown file gets the markdown 404, so a `.md` URL never returns HTML, even under a
        // client route such as `/login/<*>`. `<*>` works only at the end of a source, so this one is a regular
        // expression. Existing twins are served before any rule.
        { source: MISSING_MARKDOWN_SOURCE, target: '/404.md', status: '404-200' },
        ...clientRules,
        // `404-200` serves the 404 page with status 404 at the requested URL. A plain `404` is a redirect.
        // No rule may rewrite a miss to `/<*>.html` first: that target is missing too, and Amplify then
        // answers with an empty 404 instead of trying the next rule.
        { source: '/<*>', target: '/404.html', status: '404-200' },
    ]
}

type HeaderRule = { pattern: string, headers: Array<{ key: string, value: string }> }

/**
 * Markdown twins are copies of pages for agents, listed in `llms.txt`. Search engines index the HTML page
 * instead: `noindex` keeps a twin from competing with its page. Agents that fetch a twin still read it.
 */
export const MARKDOWN_NOINDEX = { key: 'X-Robots-Tag', value: 'noindex' }

// Text files that agents read. Without a charset, a client may not read the Japanese in them as UTF-8.
const TEXT_FILE_TYPES = [
    { pattern: '**/*.md', contentType: 'text/markdown; charset=utf-8' },
    { pattern: '/llms.txt', contentType: 'text/plain; charset=utf-8' },
    { pattern: '/robots.txt', contentType: 'text/plain; charset=utf-8' },
]

/**
 * Sent with every response. HSTS keeps visitors on HTTPS. The frame rules stop another site from framing the
 * booking, sign-in, and dashboard pages. A full Content-Security-Policy is a separate change: the pages run
 * inline scripts, Auth0, Google Maps and analytics.
 */
export const SECURITY_HEADERS = [
    { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
]

/**
 * Hashed build files never change at one URL, so browsers may keep them for a year without asking again.
 * Only scripts and styles: `/_nuxt/builds/latest.json` changes with every deploy and must stay revalidated.
 */
const IMMUTABLE_ASSET_PATTERNS = ['/_nuxt/*.js', '/_nuxt/*.css']
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable'

/**
 * Specific patterns come first and the sitewide security headers last. The Amplify guide does not say whether a
 * request that matches several patterns gets all of them, so no two patterns set the same key, and the order
 * keeps the content types and asset cache right either way. `check-site-urls.sh` checks both after a deploy.
 */
function headerRules(): HeaderRule[] {
    return [
        ...TEXT_FILE_TYPES.map(({ pattern, contentType }) => ({
            pattern,
            headers: [
                { key: 'Content-Type', value: contentType },
                ...(pattern === '**/*.md' ? [MARKDOWN_NOINDEX] : []),
            ],
        })),
        ...IMMUTABLE_ASSET_PATTERNS.map(pattern => ({
            pattern,
            headers: [{ key: 'Cache-Control', value: IMMUTABLE_CACHE }],
        })),
        { pattern: '**', headers: SECURITY_HEADERS },
    ]
}

/** Amplify custom headers, as customHttp.yml. Exported for `test/siteRules.test.ts`. */
export function siteHeaders(): string {
    // Values are single-quoted YAML, where a quote is written twice.
    const quoted = (value: string) => `'${value.replaceAll("'", "''")}'`
    return [
        'customHeaders:',
        ...headerRules().flatMap(({ pattern, headers }) => [
            `  - pattern: ${quoted(pattern)}`,
            '    headers:',
            ...headers.flatMap(({ key, value }) => [
                `      - key: ${quoted(key)}`,
                `        value: ${quoted(value)}`,
            ]),
        ]),
    ].join('\n')
}
