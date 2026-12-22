import { guidePath, publishedGuides, type Guide } from './guides'
import { localizedPath } from '@findadoc/web-base/utils/localePath'
import { PAGE_META_TITLE_ROUTES, type PageMetaTitleKey } from './pageTitles'
import { hreflangAlternates, indexableLocaleCodes, ROBOTS_DISALLOW_PATHS, type HreflangAlternate } from './seo'

/**
 * Private and non-enumerable trees the sitemap must never list. Matches
 * `robots.txt` plus `/u` (SPA profiles we cannot enumerate from the API yet).
 */
export const SITEMAP_EXCLUDE = [
    ...ROBOTS_DISALLOW_PATHS.flatMap(path => [path, `${path}/**`]),
    '/u',
    '/u/**'
] as const

export type SitemapLocaleEntry = {
    loc: string
    lastmod?: string
    alternatives: HreflangAlternate[]
}

/**
 * One sitemap row per indexable locale, each carrying the same `xhtml:link` set.
 * Directory rows are English and Japanese only, the same set generate writes,
 * so the sitemap does not advertise URLs that 404. Marketing rows stay in every
 * locale. `autoI18n` stays off so this remains a single `/sitemap.xml`.
 */
export function withLocaleAlternates<T extends { loc: string, lastmod?: string }>(
    entries: readonly T[],
    /** A hosted clinic passes the locales it has copy for. Otherwise the path decides. */
    localeCodes?: readonly string[]
): Array<Omit<T, 'loc'> & SitemapLocaleEntry> {
    return entries.flatMap(entry => {
        const codes = localeCodes ?? indexableLocaleCodes(entry.loc)
        const alternatives = hreflangAlternates(entry.loc, codes)
        return codes.map(code => ({
            ...entry,
            loc: localizedPath(entry.loc, code),
            alternatives
        }))
    })
}

/**
 * When each marketing page's text last changed, as its sitemap `lastmod`. Bump a page's date
 * in the change that rewrites its copy or head. Not the build time: a date that moves on every
 * deploy tells search engines nothing, and they learn to ignore the site's `lastmod`.
 */
export const MARKETING_PAGE_LASTMOD = {
    homeTitle: '2026-12-07',
    aboutTitle: '2026-12-07',
    submitTitle: '2026-12-07',
    termsTitle: '2026-12-07',
    privacyTitle: '2026-12-07',
    npoTitle: '2026-12-07',
    insuranceTitle: '2026-12-07',
    searchTitle: '2026-12-07',
    contactTitle: '2026-12-07'
} as const satisfies Record<PageMetaTitleKey, string>

/** Marketing pages with their `lastmod`, before locale alternates. */
export function marketingSitemapEntries(): Array<{ loc: string, lastmod: string }> {
    return (Object.entries(PAGE_META_TITLE_ROUTES) as Array<[PageMetaTitleKey, string]>)
        .map(([key, loc]) => ({ loc, lastmod: MARKETING_PAGE_LASTMOD[key] }))
}

/**
 * Titled marketing paths. A published clinic page is added by the clinic-sites
 * sitemap source, and only when that clinic's status is published.
 */
export function indexableMarketingPaths(): string[] {
    return [...Object.values(PAGE_META_TITLE_ROUTES)]
}

/** Published guides in each hub locale, dated by their last review. */
export function guideSitemapUrls(guides: readonly Guide[] = publishedGuides()): SitemapLocaleEntry[] {
    return withLocaleAlternates(guides.map(guide => ({
        loc: guidePath(guide.slug),
        ...(guide.review ? { lastmod: guide.review.lastReviewed } : {})
    })))
}

/** Public indexable paths. The same exhaustive map as document titles, per locale, then guides. */
export function publicSitemapUrls(): SitemapLocaleEntry[] {
    return [...withLocaleAlternates(marketingSitemapEntries()), ...guideSitemapUrls()]
}
