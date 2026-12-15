import type { Locale, Specialty } from '@findadoc/graphql'
import type { FacetPage } from './facetIndex'
import { locationPrefectureSlug } from '@findadoc/web-base/utils/clinicPath'
import { prefectureHubPath, cityHubPath, isIndexableCityHub } from './hubPath'
import { hubFacetLabelSource, type HubFacetLabelSource } from '@findadoc/web-base/utils/hubLabels'

/**
 * Cross-links and breadcrumb trails for directory pages.
 *
 * Templates should call these helpers rather than assembling relationships inline:
 * nearby prefectures, sibling cities/specialties, and facility/professional → facet
 * links all come from the same indexes that gate `/tokyo/dentistry`.
 */

export const RELATED_LINK_LIMIT = 8

export type BreadcrumbItem = {
    label: string
    /** Omitted on the current page so it is not a link. */
    to?: string
}

export type RelatedFacetLink = {
    path: string
    label: string
    labelJa: string
    /** Set on a facet chip so the page can name it in the reader's language (`hubFacetLabel`). */
    facet?: HubFacetLabelSource
}

export type RelatedCityLink = {
    path: string
    label: string
    labelJa: string
    facilityCount: number
}

/** Facet metadata used for cross-links. Facilities stay off this shape so pages do not serialize the directory. */
export type FacetLinkEntry = Omit<FacetPage, 'facilities'>

export type FacetIndexByPrefecture = Record<string, {
    specialties: readonly FacetLinkEntry[]
    languages: readonly FacetLinkEntry[]
    /** Doctors by gender. Older catalogs may not carry it. */
    genders?: readonly FacetLinkEntry[]
    /** Language × specialty. Older catalogs may not carry it. */
    combinations?: readonly FacetLinkEntry[]
}>

function facetsOfKind(
    entry: FacetIndexByPrefecture[string] | undefined,
    kind: FacetLinkEntry['kind']
): readonly FacetLinkEntry[] {
    if (kind === 'specialty') return entry?.specialties ?? []
    if (kind === 'language') return entry?.languages ?? []
    if (kind === 'languageSpecialty') return entry?.combinations ?? []
    return entry?.genders ?? []
}

/** The same specialty, language, or gender as `current`, wherever it is. */
function isSameFacet(
    facet: FacetLinkEntry,
    current: Pick<FacetPage, 'kind' | 'specialty' | 'locale' | 'gender'>
): boolean {
    if (current.kind === 'specialty') return facet.specialty === current.specialty
    if (current.kind === 'language') return facet.locale === current.locale
    if (current.kind === 'languageSpecialty') {
        return facet.locale === current.locale && facet.specialty === current.specialty
    }
    return facet.gender === current.gender
}

/**
 * Generated language × specialty pages in one prefecture, busiest first. A language facet
 * passes its locale and a specialty facet its specialty; hubs pass neither. Only pages the facet
 * index generated are in the catalog, so a thin pair is never linked.
 */
export function combinationFacetLinks(
    entry: FacetIndexByPrefecture[string] | undefined,
    filter: { locale?: Locale, specialty?: Specialty } = {},
    limit = RELATED_LINK_LIMIT
): FacetLinkEntry[] {
    return (entry?.combinations ?? [])
        .filter(facet => (
            (filter.locale === undefined || facet.locale === filter.locale)
            && (filter.specialty === undefined || facet.specialty === filter.specialty)
        ))
        .slice()
        .sort((left, right) => (
            (right.professionalCount - left.professionalCount) || compareLabel(left.path, right.path)
        ))
        .slice(0, limit)
}

export type ProfessionalFacetLink = {
    path: string
    label: string
    kind: 'specialty' | 'language'
    specialty?: Specialty
    locale?: Locale
}

function compareLabel(left: string, right: string): number {
    return left.localeCompare(right, 'en', { sensitivity: 'base' })
}

export function facilityCrumbs(input: {
    homeLabel: string
    prefectureLabel: string
    prefecturePath?: string
    cityLabel: string
    cityPath?: string
    /** When set, geography crumbs are skipped and this label is used instead. */
    onlineLabel?: string
    facilityLabel: string
}): BreadcrumbItem[] {
    const crumbs: BreadcrumbItem[] = [{ label: input.homeLabel, to: '/' }]

    if (input.onlineLabel) {
        crumbs.push({ label: input.onlineLabel })
    } else {
        if (input.prefectureLabel && input.prefecturePath) {
            crumbs.push({ label: input.prefectureLabel, to: input.prefecturePath })
        }
        if (input.cityLabel && input.cityPath) {
            crumbs.push({ label: input.cityLabel, to: input.cityPath })
        }
    }

    crumbs.push({ label: input.facilityLabel })
    return crumbs
}

export function prefectureHubCrumbs(input: {
    homeLabel: string
    prefectureLabel: string
}): BreadcrumbItem[] {
    return [
        { label: input.homeLabel, to: '/' },
        { label: input.prefectureLabel }
    ]
}

export function cityHubCrumbs(input: {
    homeLabel: string
    prefectureLabel: string
    prefecturePath?: string
    cityLabel: string
}): BreadcrumbItem[] {
    const crumbs: BreadcrumbItem[] = [{ label: input.homeLabel, to: '/' }]
    if (input.prefectureLabel && input.prefecturePath) {
        crumbs.push({ label: input.prefectureLabel, to: input.prefecturePath })
    }
    crumbs.push({ label: input.cityLabel })
    return crumbs
}

/** Home › prefecture › facet. A combined facet adds its language page in between. */
export function facetCrumbs(input: {
    homeLabel: string
    prefectureLabel: string
    prefecturePath?: string
    parentFacetLabel?: string
    parentFacetPath?: string
    facetLabel: string
}): BreadcrumbItem[] {
    const crumbs = cityHubCrumbs({
        homeLabel: input.homeLabel,
        prefectureLabel: input.prefectureLabel,
        prefecturePath: input.prefecturePath,
        cityLabel: input.facetLabel
    })
    if (input.parentFacetLabel && input.parentFacetPath) {
        crumbs.splice(crumbs.length - 1, 0, { label: input.parentFacetLabel, to: input.parentFacetPath })
    }
    return crumbs
}

export function professionalCrumbs(input: {
    homeLabel: string
    prefectureLabel?: string
    prefecturePath?: string
    cityLabel?: string
    cityPath?: string
    professionalLabel: string
}): BreadcrumbItem[] {
    const crumbs: BreadcrumbItem[] = [{ label: input.homeLabel, to: '/' }]
    if (input.prefectureLabel && input.prefecturePath) {
        crumbs.push({ label: input.prefectureLabel, to: input.prefecturePath })
    }
    if (input.cityLabel && input.cityPath) {
        crumbs.push({ label: input.cityLabel, to: input.cityPath })
    }
    crumbs.push({ label: input.professionalLabel })
    return crumbs
}

export function facilityHubPaths(
    address: {
        prefectureEn?: string | null
        cityEn?: string | null
    } | null | undefined,
    online?: boolean | null
): { prefecturePath?: string, cityPath?: string } {
    if (online === true) {
        return {}
    }
    return {
        prefecturePath: prefectureHubPath(address?.prefectureEn),
        cityPath: cityHubPath(address?.prefectureEn, address?.cityEn)
    }
}

/**
 * Sibling facets in the same prefecture, and the same specialty/language in other
 * prefectures. Nearby is volume-ordered (professional count) because the index has
 * no adjacency graph.
 */
export function relatedFacetLinks(
    current: Pick<FacetPage, 'kind' | 'path' | 'prefectureSlug' | 'specialty' | 'locale' | 'gender'>,
    byPrefecture: FacetIndexByPrefecture,
    limit = RELATED_LINK_LIMIT
): { samePlace: RelatedFacetLink[], nearbySame: RelatedFacetLink[] } {
    const sameKindHere = facetsOfKind(byPrefecture[current.prefectureSlug], current.kind)

    // A combined facet's siblings share its language: other specialties in English.
    const samePlace = sameKindHere
        .filter(facet => facet.path !== current.path)
        .filter(facet => current.kind !== 'languageSpecialty' || facet.locale === current.locale)
        .slice()
        .sort((left, right) => compareLabel(left.label, right.label))
        .slice(0, limit)
        .map(facet => ({
            path: facet.path,
            label: facet.label,
            labelJa: facet.label,
            facet: hubFacetLabelSource(facet)
        }))

    const nearby: FacetLinkEntry[] = []
    for (const [prefectureSlug, entry] of Object.entries(byPrefecture)) {
        if (prefectureSlug === current.prefectureSlug) {
            continue
        }
        const match = facetsOfKind(entry, current.kind).find(facet => isSameFacet(facet, current))
        if (match) {
            nearby.push(match)
        }
    }

    const nearbySame = nearby
        .sort((left, right) => (
            (right.professionalCount - left.professionalCount)
            || compareLabel(left.prefectureEn, right.prefectureEn)
        ))
        .slice(0, limit)
        .map(facet => ({
            path: facet.path,
            label: facet.prefectureEn,
            labelJa: facet.prefectureJa || facet.prefectureEn
        }))

    return { samePlace, nearbySame }
}

/**
 * Other cities in the same prefecture, busiest first, so a city hub can point at
 * sibling places without sending the reader back through the prefecture list.
 * Thin (noindex) city hubs are omitted — same threshold as the sitemap.
 */
export function siblingCityLinks(
    current: { path: string },
    cities: readonly {
        path: string
        cityEn: string
        cityJa: string
        facilities: readonly unknown[]
    }[],
    limit = RELATED_LINK_LIMIT
): RelatedCityLink[] {
    return cities
        .filter(city => (
            city.path !== current.path
            && isIndexableCityHub(city.facilities.length)
        ))
        .slice()
        .sort((left, right) => (
            right.facilities.length - left.facilities.length
            || compareLabel(left.cityEn, right.cityEn)
        ))
        .slice(0, limit)
        .map(city => ({
            path: city.path,
            label: city.cityEn,
            labelJa: city.cityJa || city.cityEn,
            facilityCount: city.facilities.length
        }))
}

function uniquePrefectureSlugs(
    facilities: readonly { contact?: { address?: { prefectureEn?: string | null } | null } | null }[]
): string[] {
    const slugs: string[] = []
    const seen = new Set<string>()
    for (const facility of facilities) {
        const slug = locationPrefectureSlug(facility.contact?.address?.prefectureEn)
        if (!slug || seen.has(slug)) {
            continue
        }
        seen.add(slug)
        slugs.push(slug)
    }
    return slugs
}

/**
 * Facet pages a professional actually qualifies for: each specialty and language, in
 * each prefecture they practise, only when that combination cleared the facet threshold.
 */
export function professionalFacetLinks(
    professional: {
        specialties?: Specialty[] | null
        spokenLanguages?: Locale[] | null
    },
    facilities: readonly { contact?: { address?: { prefectureEn?: string | null } | null } | null }[],
    byPrefecture: FacetIndexByPrefecture
): ProfessionalFacetLink[] {
    const links: ProfessionalFacetLink[] = []
    const seen = new Set<string>()

    for (const prefectureSlug of uniquePrefectureSlugs(facilities)) {
        const bucket = byPrefecture[prefectureSlug]
        if (!bucket) {
            continue
        }

        for (const specialty of professional.specialties ?? []) {
            const facet = bucket.specialties.find(entry => entry.specialty === specialty)
            if (!facet || seen.has(facet.path)) {
                continue
            }
            seen.add(facet.path)
            links.push({
                path: facet.path,
                label: facet.label,
                kind: 'specialty',
                specialty: facet.specialty
            })
        }

        for (const locale of professional.spokenLanguages ?? []) {
            const facet = bucket.languages.find(entry => entry.locale === locale)
            if (!facet || seen.has(facet.path)) {
                continue
            }
            seen.add(facet.path)
            links.push({
                path: facet.path,
                label: facet.label,
                kind: 'language',
                locale: facet.locale
            })
        }
    }

    return links
}

/**
 * Facet pages this facility qualifies for in its prefecture: its staff's specialties and
 * languages, and the clinic's own languages. Uses the same thresholded catalog as professional
 * pages so thin combinations stay unlinkable.
 */
export function facilityFacetLinks(
    facility: {
        online?: boolean | null
        contact?: { address?: { prefectureEn?: string | null } | null } | null
        supportedLanguages?: readonly Locale[] | null
        healthcareProfessionals?: readonly {
            specialties?: Specialty[] | null
            spokenLanguages?: Locale[] | null
        }[] | null
    },
    byPrefecture: FacetIndexByPrefecture
): ProfessionalFacetLink[] {
    if (facility.online === true) {
        return []
    }

    const professionals = facility.healthcareProfessionals ?? []
    // The clinic's own languages put it on those language pages, so link them too.
    const languages = [
        ...professionals.flatMap(professional => professional.spokenLanguages ?? []),
        ...facility.supportedLanguages ?? []
    ]
    if (!professionals.length && !languages.length) {
        return []
    }

    return professionalFacetLinks(
        {
            specialties: [...new Set(professionals.flatMap(professional => professional.specialties ?? []))],
            spokenLanguages: [...new Set(languages)]
        },
        [facility],
        byPrefecture
    )
}
