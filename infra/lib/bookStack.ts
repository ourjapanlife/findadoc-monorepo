import type { CfnApp } from 'aws-cdk-lib/aws-amplify'
import type { Construct } from 'constructs'
import { AmplifySiteStack, type AmplifySiteStackProps, type HeaderRule } from './amplifySiteStack.js'
import { UPLOADS_ORIGIN } from './clinicsStack.js'

export type BookStackProps = Pick<AmplifySiteStackProps,
    'env' | 'domainName' | 'branchName' | 'repository' | 'subjectPrefix' | 'deployRoleName' | 'previewRoleName'>

const API_ORIGIN = 'https://api.findadoc.jp'
// Clinic logos are files of the site, stored as site paths.
const SITE_ORIGIN = 'https://www.findadoc.jp'

/**
 * The book app runs only its own files, as the admin and clinics apps do: the build moves Nuxt's inline
 * scripts into files, so `script-src` needs no hash. Styles allow inline `style` attributes (the clinic
 * colour). Images are its own and clinic logos from the site. The browser uploads a patient's file to the
 * uploads bucket directly. Nobody signs in, so there is no Auth0 origin.
 */
export const BOOK_CONTENT_SECURITY_POLICY = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: ${SITE_ORIGIN}`,
    "font-src 'self'",
    `connect-src 'self' ${API_ORIGIN} ${UPLOADS_ORIGIN} https://*.sentry.io`,
    "form-action 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
].join('; ')

/**
 * book.findadoc.jp: Find a Doc Book, where patients book a clinic visit and manage it. Its own Amplify app
 * on the shared construct, with its own deploy and preview roles. Pull request previews are `pr-<n>`
 * branches on its default domain.
 */
export class BookStack extends AmplifySiteStack {
    constructor(scope: Construct, id: string, props: BookStackProps) {
        super(scope, id, {
            ...props,
            appName: 'findadoc-book',
            appDescription: 'book.findadoc.jp patient booking (Find a Doc Book)',
            branchDescription: 'Production book app',
            subdomainPrefixes: ['book'],
            packageName: '@findadoc/book',
            outputDirectory: 'apps/book/.output/public',
            customRules: bookRules(),
            headerRules: bookHeaderRules(),
            contentSecurityPolicy: BOOK_CONTENT_SECURITY_POLICY,
        })
    }
}

/**
 * A single-page app: a path with no file extension gets the app shell, so a Book page and a manage link
 * open in any locale. Files are served before any rule. Exported for tests.
 */
export function bookRules(): CfnApp.CustomRuleProperty[] {
    return [
        { source: '</^[^.]+$/>', target: '/200.html', status: '200' },
        { source: '/<*>', target: '/404.html', status: '404-200' },
    ]
}

/** Nothing here is indexed. Build files are named by their contents, so browsers keep them for a year. */
export function bookHeaderRules(): HeaderRule[] {
    return [
        { pattern: '**', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
        { pattern: '/_nuxt/*.js', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
        { pattern: '/_nuxt/*.css', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ]
}
