import { DEFAULT_LOCALE_CODE, LOCALE_CODES } from './localePath'

/**
 * Pages behind sign-in. Moderators and clinic staff are a handful of people who
 * open these all day, so their visits would drown out the visitors analytics is for,
 * and the clinic dashboard shows patient bookings. `/dashboard` is the clinic-host
 * bounce to the clinic dashboard.
 */
export const SIGNED_IN_PAGE_ROOTS = ['my-page', 'clinic-dashboard', 'dashboard'] as const

/**
 * Pages the Google tag never runs on: the signed-in pages, and booking (`/book/[clinicId]`
 * holds the intake form with health answers, `/book/manage` the patient's booking).
 * An Ads tag has no purpose there, and it must never be able to read patient data.
 */
export const GOOGLE_TAG_EXCLUDED_ROOTS = [...SIGNED_IN_PAGE_ROOTS, 'book'] as const

const PREFIXED_LOCALE_CODES_LOWER = new Set(
    LOCALE_CODES.filter(code => code !== DEFAULT_LOCALE_CODE).map(code => code.toLowerCase())
)

function decodedSegment(segment: string): string {
    try {
        return decodeURIComponent(segment).toLowerCase()
    } catch {
        return segment.toLowerCase()
    }
}

/**
 * The page root, lower-cased and without a locale prefix. Vue Router matches paths
 * case-insensitively, so `/JA-JP/Book/x` opens the booking page and must read as `book`.
 */
function pageRoot(path: string): string {
    const segments = (path.split(/[?#]/)[0] ?? '').split('/').filter(Boolean).map(decodedSegment)
    const first = segments[0] ?? ''
    return PREFIXED_LOCALE_CODES_LOWER.has(first) ? segments[1] ?? '' : first
}

/** True when the Google tag must not load or send on `path`, with or without a locale prefix. */
export function isGoogleTagExcludedPath(path: string): boolean {
    return (GOOGLE_TAG_EXCLUDED_ROOTS as readonly string[]).includes(pageRoot(path))
}

/**
 * What the router does before a navigation. The tag cannot be unloaded, so entering an
 * excluded page with it loaded is a full page load, which starts without it.
 */
export function googleTagNavigation(toPath: string, tagLoaded: boolean): 'continue' | 'reload' {
    return tagLoaded && isGoogleTagExcludedPath(toPath) ? 'reload' : 'continue'
}

/** Whether to load the tag after a navigation: only off excluded pages, and only with consent. */
export function shouldLoadGoogleTagAfter(toPath: string, consentGranted: boolean): boolean {
    return consentGranted && !isGoogleTagExcludedPath(toPath)
}
