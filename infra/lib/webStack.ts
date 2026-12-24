import type { CfnApp } from 'aws-cdk-lib/aws-amplify'
import type { Construct } from 'constructs'
import { AmplifySiteStack, amplifyCustomHeaders, type AmplifySiteStackProps, type HeaderRule } from './amplifySiteStack.js'

export { SECURITY_HEADERS } from './amplifySiteStack.js'

export type WebStackProps = Pick<AmplifySiteStackProps,
    'env' | 'domainName' | 'branchName' | 'repository' | 'subjectPrefix' | 'deployRoleName' | 'previewRoleName'>

// Every site locale but the default, as in packages/web-base/i18n/localeList.ts.
// `test/siteRules.test.ts` checks the two match.
export const PREFIXED_LOCALES = [
    'ja-JP', 'zh-CN', 'vi-VN', 'ko-KR', 'tl-PH', 'ne-NP', 'id-ID', 'pt-BR', 'fr-FR', 'ru-RU', 'de-DE', 'it-IT'
]
// Client routes that `nuxi generate` does not write, in every locale. Same set as apps/web/public/_redirects.
// `search` is not one: generate writes it in every locale, and a rewrite here would win over that file.
// Client-only pages, in every locale. A tree (`u/…`) is one regular expression in `clientTreeRule`.
// `book` is a clinic hostname's bounce to the book app; the pages under it moved there.
const CLIENT_PATHS = ['book', 'dashboard']
const CLIENT_TREES = ['u']

/** Find a Doc for Clinics (`apps/clinics`), where the clinic dashboard moved from `/clinic-dashboard`. */
export const CLINICS_APP_ORIGIN = 'https://clinics.findadoc.jp'

/** Find a Doc Book (`apps/book`), where the booking pages moved from `/book/*`. It keeps the locale prefix. */
export const BOOK_APP_ORIGIN = 'https://book.findadoc.jp'

/**
 * Pages that moved off the site, in every locale. The dashboard keeps its clinic id in the clinics app, which
 * has no locale in its paths. A Book page and the manage link keep their locale and path in the book app;
 * the browser keeps a manage link's `#token` across the redirect. Issue #477 removes the book redirects once
 * old links are gone. The site signs nobody in, so `/login` goes to the locale's home page.
 */
function movedPageRules(): CfnApp.CustomRuleProperty[] {
    return ['', ...PREFIXED_LOCALES].flatMap(locale => {
        const root = locale === '' ? '' : `/${locale}`
        return [
            { source: `${root}/clinic-dashboard`, target: `${CLINICS_APP_ORIGIN}/`, status: '301' },
            { source: `${root}/clinic-dashboard/<*>`, target: `${CLINICS_APP_ORIGIN}/<*>`, status: '301' },
            { source: `${root}/book/<*>`, target: `${BOOK_APP_ORIGIN}${root}/<*>`, status: '301' },
            { source: `${root}/login`, target: root === '' ? '/' : root, status: '301' },
            { source: `${root}/login/<*>`, target: root === '' ? '/' : root, status: '301' },
        ]
    })
}

/**
 * The app shell for any path under a client tree, in any locale, except a path that ends in `.md`. Amplify
 * applies a `200` rewrite before a `404-200` rule whatever their order, so a `<*>` tree rule would serve the
 * shell for `/book/x.md`. The lookahead is the form AWS's own SPA example uses.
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

/**
 * The findadoc.jp site: the apex, which redirects to www, and every `*.findadoc.jp` name, including clinic
 * hostnames. The apex is an alias A record that Amplify writes on the existing zone. Pull request previews
 * are not names under findadoc.jp, because the wildcard serves the production branch.
 */
export class WebStack extends AmplifySiteStack {
    constructor(scope: Construct, id: string, props: WebStackProps) {
        super(scope, id, {
            ...props,
            appName: 'findadoc-web',
            appDescription: 'findadoc.jp site',
            branchDescription: 'Production site',
            // An empty prefix is the apex. The wildcard does not include it,
            // and a browser cannot open https://*.findadoc.jp.
            subdomainPrefixes: ['', '*'],
            packageName: '@findadoc/web',
            // `nuxi generate` writes index.html here.
            outputDirectory: 'apps/web/.output/public',
            customRules: siteRules(props.domainName),
            headerRules: siteHeaderRules(),
        })
    }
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
        // client route such as `/u/<*>`. A redirect still wins: `/book/x.md` moves to the book app. `<*>`
        // works only at the end of a source, so this one is a regular expression. Existing twins are served
        // before any rule.
        { source: MISSING_MARKDOWN_SOURCE, target: '/404.md', status: '404-200' },
        ...movedPageRules(),
        ...clientRules,
        // `404-200` serves the 404 page with status 404 at the requested URL. A plain `404` is a redirect.
        // No rule may rewrite a miss to `/<*>.html` first: that target is missing too, and Amplify then
        // answers with an empty 404 instead of trying the next rule.
        { source: '/<*>', target: '/404.html', status: '404-200' },
    ]
}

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
 * Hashed build files never change at one URL, so browsers may keep them for a year without asking again.
 * Only scripts and styles: `/_nuxt/builds/latest.json` changes with every deploy and must stay revalidated.
 */
const IMMUTABLE_ASSET_PATTERNS = ['/_nuxt/*.js', '/_nuxt/*.css']
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable'

/**
 * The site's header rules. `amplifyCustomHeaders` adds the security headers on every path after them. No two
 * patterns set the same key, and the order keeps the content types and asset cache right either way.
 * `check-site-urls.sh` checks both after a deploy.
 */
function siteHeaderRules(): HeaderRule[] {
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
    ]
}

/** Amplify custom headers, as customHttp.yml. Exported for `test/siteRules.test.ts`. */
export function siteHeaders(): string {
    return amplifyCustomHeaders(siteHeaderRules())
}
