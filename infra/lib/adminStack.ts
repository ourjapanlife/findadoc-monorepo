import type { CfnApp } from 'aws-cdk-lib/aws-amplify'
import type { Construct } from 'constructs'
import { AmplifySiteStack, type AmplifySiteStackProps, type HeaderRule } from './amplifySiteStack.js'

export type AdminStackProps = Pick<AmplifySiteStackProps,
    'env' | 'domainName' | 'branchName' | 'repository' | 'subjectPrefix' | 'deployRoleName' | 'previewRoleName'>

const AUTH0_ORIGIN = 'https://findadoc.jp.auth0.com'
const API_ORIGIN = 'https://api.findadoc.jp'

/**
 * The admin app runs only its own files. The build moves Nuxt's inline scripts into files
 * (apps/admin/modules/externalInlineScripts.ts), so `script-src` needs no hash. Styles allow inline
 * `style` attributes, which Vue bindings set. The API, Auth0, and Sentry are the only other origins:
 * Auth0's silent sign-in runs in a frame, and its login page takes the form post.
 */
export const ADMIN_CONTENT_SECURITY_POLICY = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${API_ORIGIN} ${AUTH0_ORIGIN} https://*.sentry.io`,
    `frame-src ${AUTH0_ORIGIN}`,
    `form-action 'self' ${AUTH0_ORIGIN}`,
    "manifest-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
].join('; ')

/**
 * admin.findadoc.jp: the moderator and admin app. Its own Amplify app on the shared construct, with
 * its own deploy and preview roles. Pull request previews are `pr-<n>` branches on its default domain.
 */
export class AdminStack extends AmplifySiteStack {
    constructor(scope: Construct, id: string, props: AdminStackProps) {
        super(scope, id, {
            ...props,
            appName: 'findadoc-admin',
            appDescription: 'admin.findadoc.jp moderator and admin app',
            branchDescription: 'Production admin app',
            subdomainPrefixes: ['admin'],
            packageName: '@findadoc/admin',
            outputDirectory: 'apps/admin/.output/public',
            customRules: adminRules(),
            headerRules: adminHeaderRules(),
            contentSecurityPolicy: ADMIN_CONTENT_SECURITY_POLICY,
        })
    }
}

/**
 * A single-page app: a path with no file extension gets the app shell, so a reload on
 * `/submissions` works. Files are served before any rule. Exported for tests.
 */
export function adminRules(): CfnApp.CustomRuleProperty[] {
    return [
        { source: '</^[^.]+$/>', target: '/200.html', status: '200' },
        { source: '/<*>', target: '/404.html', status: '404-200' },
    ]
}

/** Nothing here is indexed. Build files are named by their contents, so browsers keep them for a year. */
export function adminHeaderRules(): HeaderRule[] {
    return [
        { pattern: '**', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
        { pattern: '/_nuxt/*.js', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
        { pattern: '/_nuxt/*.css', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ]
}
