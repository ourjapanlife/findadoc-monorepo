import type { CfnApp } from 'aws-cdk-lib/aws-amplify'
import type { Construct } from 'constructs'
import { AmplifySiteStack, type AmplifySiteStackProps, type HeaderRule } from './amplifySiteStack.js'
import { FINDADOC_ENV } from './environment.js'

export type ClinicsStackProps = Pick<AmplifySiteStackProps,
    'env' | 'domainName' | 'branchName' | 'repository' | 'subjectPrefix' | 'deployRoleName' | 'previewRoleName'>

const AUTH0_ORIGIN = 'https://findadoc.jp.auth0.com'
const API_ORIGIN = 'https://api.findadoc.jp'
// Clinic logos are files of the site, stored as site paths.
const SITE_ORIGIN = 'https://www.findadoc.jp'
// Presigned URLs for payment QR images and booking files point at the uploads bucket (uploadsStack.ts).
export const UPLOADS_ORIGIN = `https://findadoc-uploads-${FINDADOC_ENV.account}.s3.${FINDADOC_ENV.region}.amazonaws.com`

/**
 * The clinics app runs only its own files, as the admin app does: the build moves Nuxt's inline scripts
 * into files, so `script-src` needs no hash. Styles allow inline `style` attributes and the calendar's
 * own style element. Images come from the site (logos), the uploads bucket (QR images), and `blob:` (a QR
 * image before it is saved). The browser uploads to the bucket directly.
 */
export const CLINICS_CONTENT_SECURITY_POLICY = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${SITE_ORIGIN} ${UPLOADS_ORIGIN}`,
    "font-src 'self'",
    `connect-src 'self' ${API_ORIGIN} ${AUTH0_ORIGIN} ${UPLOADS_ORIGIN} https://*.sentry.io`,
    `frame-src ${AUTH0_ORIGIN}`,
    `form-action 'self' ${AUTH0_ORIGIN}`,
    "manifest-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
].join('; ')

/**
 * clinics.findadoc.jp: Find a Doc for Clinics, where clinic staff manage bookings. Its own Amplify app on
 * the shared construct, with its own deploy and preview roles. Pull request previews are `pr-<n>` branches
 * on its default domain.
 */
export class ClinicsStack extends AmplifySiteStack {
    constructor(scope: Construct, id: string, props: ClinicsStackProps) {
        super(scope, id, {
            ...props,
            appName: 'findadoc-clinics',
            appDescription: 'clinics.findadoc.jp clinic dashboard (Find a Doc for Clinics)',
            branchDescription: 'Production clinics app',
            subdomainPrefixes: ['clinics'],
            packageName: '@findadoc/clinics',
            outputDirectory: 'apps/clinics/.output/public',
            customRules: clinicsRules(),
            headerRules: clinicsHeaderRules(),
            contentSecurityPolicy: CLINICS_CONTENT_SECURITY_POLICY,
        })
    }
}

/**
 * A single-page app: a path with no file extension gets the app shell, so a reload on a clinic's page
 * works. Files are served before any rule. Exported for tests.
 */
export function clinicsRules(): CfnApp.CustomRuleProperty[] {
    return [
        { source: '</^[^.]+$/>', target: '/200.html', status: '200' },
        { source: '/<*>', target: '/404.html', status: '404-200' },
    ]
}

/** Nothing here is indexed. Build files are named by their contents, so browsers keep them for a year. */
export function clinicsHeaderRules(): HeaderRule[] {
    return [
        { pattern: '**', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
        { pattern: '/_nuxt/*.js', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
        { pattern: '/_nuxt/*.css', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ]
}
