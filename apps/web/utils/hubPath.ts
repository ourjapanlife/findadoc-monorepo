import { locationCitySlug, locationPrefectureSlug } from '@findadoc/web-base/utils/clinicPath'
import { LOCALE_CODES } from '@findadoc/web-base/utils/localePath'

/**
 * First path segments that already belong to a real page. A geography hub at
 * `/search` or `/doctor` would steal those routes; Nuxt static files win, but
 * we still omit them from the hub index so a prefecture named "Search" 404s
 * instead of colliding.
 */
export const RESERVED_HUB_SEGMENTS = new Set([
    'about',
    'terms',
    'privacypolicy',
    'submit',
    'npo',
    'insurance',
    'contact',
    'search',
    'login',
    'my-page',
    'clinic',
    'doctor',
    'u',
    'moderation',
    '404'
])

// A locale prefix must not be captured as a prefecture if it ever reaches this check.
for (const code of LOCALE_CODES) {
    RESERVED_HUB_SEGMENTS.add(code)
    RESERVED_HUB_SEGMENTS.add(code.toLowerCase())
}

/** Language facet slugs end with this (`/tokyo/english-speaking`). Lives here so `facetPath` can import it. */
export const LANGUAGE_FACET_SUFFIX = '-speaking'

/** City hubs with fewer than this many facilities get `noindex` and stay out of the sitemap. */
export const INDEXABLE_CITY_HUB_MIN_FACILITIES = 2

export function isReservedHubSegment(segment: string): boolean {
    return RESERVED_HUB_SEGMENTS.has(segment)
}

export function isIndexableCityHub(facilityCount: number): boolean {
    return facilityCount >= INDEXABLE_CITY_HUB_MIN_FACILITIES
}

export function prefectureHubPathFromSlug(prefectureSlug: string): string | undefined {
    if (!prefectureSlug || isReservedHubSegment(prefectureSlug)) {
        return undefined
    }
    return `/${prefectureSlug}`
}

export function cityHubPathFromSlugs(prefectureSlug: string, citySlug: string): string | undefined {
    if (!prefectureSlug || !citySlug || isReservedHubSegment(prefectureSlug)) {
        return undefined
    }
    return `/${prefectureSlug}/${citySlug}`
}

export function prefectureHubPath(prefectureEn: string | null | undefined): string | undefined {
    return prefectureHubPathFromSlug(locationPrefectureSlug(prefectureEn))
}

export function cityHubPath(
    prefectureEn: string | null | undefined,
    cityEn: string | null | undefined
): string | undefined {
    return cityHubPathFromSlugs(locationPrefectureSlug(prefectureEn), locationCitySlug(cityEn))
}

/**
 * Runtime `/tokyo`, `/tokyo/shibuya` and `/tokyo/english-speaking/dentistry`, plus the filesystem
 * placeholders `/[prefecture]` that `siteTitle.spec.ts` derives from the Vue page files.
 */
export function isGeographyHubRoute(path: string): boolean {
    const trimmed = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
    const parts = trimmed.split('/').filter(Boolean)

    if (parts.length < 1 || parts.length > 3) {
        return false
    }

    if (parts[0] === '[prefecture]') {
        return true
    }

    // A third segment is only a language × specialty facet (`/tokyo/english-speaking/dentistry`).
    if (parts.length === 3 && !(parts[1] ?? '').endsWith(LANGUAGE_FACET_SUFFIX)) {
        return false
    }

    return !isReservedHubSegment(parts[0] ?? '')
}
