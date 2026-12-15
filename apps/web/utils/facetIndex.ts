import {
    genderFacetDisplayName,
    genderFacetPathFromSlugs,
    isIndexableFacet,
    languageFacetDisplayName,
    languageFacetPathFromSlugs,
    languageSpecialtyFacetPathFromSlugs,
    specialtyFacetDisplayName,
    specialtyFacetPathFromSlugs
} from './facetPath'
import { locationPrefectureSlug } from '@findadoc/web-base/utils/clinicPath'
import { prefectureHubPathFromSlug } from './hubPath'
import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'
import { DOCTOR_GENDERS, doctorGenderOf, type DoctorGender } from '@findadoc/web-base/utils/searchMoreFilters'
import type { HealthcareProfessional, Locale, Specialty } from '@findadoc/graphql'

/** `languageSpecialty` is one professional matching both: `/tokyo/english-speaking/dentistry`. */
export type FacetKind = 'specialty' | 'language' | 'gender' | 'languageSpecialty'

export type FacetProfessional = Pick<HealthcareProfessional, 'id'> & {
    specialties?: HealthcareProfessional['specialties'] | null
    spokenLanguages?: HealthcareProfessional['spokenLanguages'] | null
    gender?: HealthcareProfessional['gender'] | null
    updatedDate?: string | null
}

export type FacetFacilitySource = {
    id: string
    nameEn?: string | null
    nameJa?: string | null
    updatedDate?: string | null
    /** Online clinics are not prefecture specialty/language facets. */
    online?: boolean | null
    /** Languages the clinic itself supports, such as through interpreters, with or without a doctor who speaks them. */
    supportedLanguages?: readonly Locale[] | null
    contact?: {
        address?: {
            cityEn?: string | null
            cityJa?: string | null
            prefectureEn?: string | null
            prefectureJa?: string | null
        } | null
    } | null
    healthcareProfessionals?: FacetProfessional[] | null
}

export type FacetPage = {
    kind: FacetKind
    prefectureSlug: string
    prefectureEn: string
    prefectureJa: string
    path: string
    slug: string
    specialty?: Specialty
    locale?: Locale
    gender?: DoctorGender
    label: string
    professionalCount: number
    facilities: FacilitySearchResult[]
    updatedDate?: string
}

type MutableFacet = {
    kind: FacetKind
    prefectureSlug: string
    prefectureEnLabels: string[]
    prefectureJaLabels: string[]
    path: string
    slug: string
    specialty?: Specialty
    locale?: Locale
    gender?: DoctorGender
    label: string
    professionalIds: Set<string>
    /** Clinics listed for their own language support, with no doctor on the page. */
    clinicOnlyIds: Set<string>
    facilitiesById: Map<string, FacilitySearchResult>
    updatedDates: string[]
}

type FacetCounters = 'professionalIds' | 'clinicOnlyIds' | 'facilitiesById' | 'updatedDates'

function compareName(left: string, right: string): number {
    return left.localeCompare(right, 'en', { sensitivity: 'base' })
}

function majorityLabel(labels: readonly string[], fallback: string): string {
    const counts = new Map<string, number>()
    for (const label of labels) {
        const trimmed = label.trim()
        if (!trimmed) {
            continue
        }
        counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1)
    }

    let best = fallback
    let bestCount = 0
    for (const [label, count] of counts) {
        if (count > bestCount) {
            best = label
            bestCount = count
        }
    }

    return best
}

function latestTimestamp(values: readonly string[]): string | undefined {
    let best: string | undefined
    let bestMs = Number.NEGATIVE_INFINITY
    for (const value of values) {
        const milliseconds = Date.parse(value)
        if (!Number.isNaN(milliseconds) && milliseconds > bestMs) {
            best = value
            bestMs = milliseconds
        }
    }
    return best
}

function asSearchResult(
    facility: FacetFacilitySource,
    professionals: FacetProfessional[]
): FacilitySearchResult {
    return {
        ...facility,
        healthcareProfessionals: professionals
    } as FacilitySearchResult
}

function matchingProfessionals(
    facility: FacetFacilitySource,
    matches: (professional: FacetProfessional) => boolean
): FacetProfessional[] {
    return (facility.healthcareProfessionals ?? []).filter(matches)
}

function ensureFacet(
    facets: Map<string, MutableFacet>,
    key: string,
    init: Omit<MutableFacet, FacetCounters>
): MutableFacet {
    const existing = facets.get(key)
    if (existing) {
        return existing
    }

    // Fresh label arrays: candidates in one prefecture share an `init` template.
    const created: MutableFacet = {
        ...init,
        prefectureEnLabels: [],
        prefectureJaLabels: [],
        professionalIds: new Set(),
        clinicOnlyIds: new Set(),
        facilitiesById: new Map(),
        updatedDates: []
    }
    facets.set(key, created)
    return created
}

/**
 * Adds a facility with its matching staff. A clinic that supports the language itself is
 * added with no matching staff too: its card shows the clinic's own languages.
 */
function addToFacet(
    facet: MutableFacet,
    facility: FacetFacilitySource,
    professionals: FacetProfessional[],
    address: NonNullable<NonNullable<FacetFacilitySource['contact']>['address']> | undefined,
    clinicMatches: boolean
) {
    if (!professionals.length && !clinicMatches) {
        return
    }
    if (!professionals.length) {
        facet.clinicOnlyIds.add(facility.id)
    }

    for (const professional of professionals) {
        facet.professionalIds.add(professional.id)
        if (professional.updatedDate) {
            facet.updatedDates.push(professional.updatedDate)
        }
    }
    if (facility.updatedDate) {
        facet.updatedDates.push(facility.updatedDate)
    }
    if (address?.prefectureEn) {
        facet.prefectureEnLabels.push(address.prefectureEn)
    }
    if (address?.prefectureJa) {
        facet.prefectureJaLabels.push(address.prefectureJa)
    }
    facet.facilitiesById.set(facility.id, asSearchResult(facility, professionals))
}

function finishFacet(facet: MutableFacet): FacetPage | undefined {
    // A clinic listed by its own languages counts as one result, like one doctor.
    if (!isIndexableFacet(facet.professionalIds.size + facet.clinicOnlyIds.size)) {
        return undefined
    }

    const facilities = [...facet.facilitiesById.values()]
        .sort((left, right) => compareName(left.nameEn ?? '', right.nameEn ?? ''))

    return {
        kind: facet.kind,
        prefectureSlug: facet.prefectureSlug,
        prefectureEn: majorityLabel(facet.prefectureEnLabels, facet.prefectureSlug),
        prefectureJa: majorityLabel(facet.prefectureJaLabels, ''),
        path: facet.path,
        slug: facet.slug,
        specialty: facet.specialty,
        locale: facet.locale,
        gender: facet.gender,
        label: facet.label,
        professionalCount: facet.professionalIds.size,
        facilities,
        updatedDate: latestTimestamp(facet.updatedDates)
    }
}

export type FacetBucket = {
    specialties: FacetPage[]
    languages: FacetPage[]
    genders: FacetPage[]
    /** Language × specialty pages. */
    combinations: FacetPage[]
}

export function emptyFacetBucket(): FacetBucket {
    return { specialties: [], languages: [], genders: [], combinations: [] }
}

/**
 * One facet a facility may add its staff to: a key, the page it fills, who on staff counts,
 * and for a language page, whether the clinic's own languages put it on the page.
 */
type FacetCandidate = {
    key: string
    init: Omit<MutableFacet, FacetCounters>
    matches: (professional: FacetProfessional) => boolean
    clinicMatches?: (facility: FacetFacilitySource) => boolean
}

function languageSpecialtyCandidates(
    prefectureSlug: string,
    prefecturePath: string,
    professionals: readonly FacetProfessional[]
): FacetCandidate[] {
    const shared = { prefectureSlug, prefectureEnLabels: [], prefectureJaLabels: [] }
    const candidates = new Map<string, FacetCandidate>()

    for (const professional of professionals) {
        for (const locale of professional.spokenLanguages ?? []) {
            for (const specialty of professional.specialties ?? []) {
                const path = languageSpecialtyFacetPathFromSlugs(prefectureSlug, locale, specialty)
                const key = `${prefectureSlug}:languageSpecialty:${locale}:${specialty}`
                if (!path || candidates.has(key)) {
                    continue
                }
                candidates.set(key, {
                    key,
                    init: {
                        ...shared,
                        kind: 'languageSpecialty',
                        path,
                        slug: path.slice(prefecturePath.length + 1),
                        locale,
                        specialty,
                        label: specialtyFacetDisplayName(specialty)
                    },
                    // The same professional speaks the language and practises the specialty.
                    matches: candidate => (candidate.spokenLanguages ?? []).includes(locale)
                      && (candidate.specialties ?? []).includes(specialty)
                })
            }
        }
    }

    return [...candidates.values()]
}

function facetCandidates(
    prefectureSlug: string,
    prefecturePath: string,
    professionals: readonly FacetProfessional[],
    clinicLanguages: readonly Locale[]
): FacetCandidate[] {
    const shared = { prefectureSlug, prefectureEnLabels: [], prefectureJaLabels: [] }
    const slugOf = (path: string) => path.slice(prefecturePath.length + 1)
    const candidates: FacetCandidate[] = []

    for (const specialty of new Set(professionals.flatMap(professional => professional.specialties ?? []))) {
        const path = specialtyFacetPathFromSlugs(prefectureSlug, specialty)
        if (path) {
            candidates.push({
                key: `${prefectureSlug}:specialty:${specialty}`,
                init: {
                    ...shared,
                    kind: 'specialty',
                    path,
                    slug: slugOf(path),
                    specialty,
                    label: specialtyFacetDisplayName(specialty)
                },
                matches: professional => (professional.specialties ?? []).includes(specialty)
            })
        }
    }

    const languages = [...professionals.flatMap(professional => professional.spokenLanguages ?? []), ...clinicLanguages]
    for (const locale of new Set(languages)) {
        const path = languageFacetPathFromSlugs(prefectureSlug, locale)
        if (path) {
            candidates.push({
                key: `${prefectureSlug}:language:${locale}`,
                init: {
                    ...shared,
                    kind: 'language',
                    path,
                    slug: slugOf(path),
                    locale,
                    label: languageFacetDisplayName(locale)
                },
                matches: professional => (professional.spokenLanguages ?? []).includes(locale),
                clinicMatches: facility => (facility.supportedLanguages ?? []).includes(locale)
            })
        }
    }

    for (const candidate of languageSpecialtyCandidates(prefectureSlug, prefecturePath, professionals)) {
        candidates.push(candidate)
    }

    // A gender on record only: UNKNOWN and UNSPECIFIED count toward neither page.
    for (const gender of DOCTOR_GENDERS) {
        const path = genderFacetPathFromSlugs(prefectureSlug, gender)
        if (path) {
            candidates.push({
                key: `${prefectureSlug}:gender:${gender}`,
                init: {
                    ...shared,
                    kind: 'gender',
                    path,
                    slug: slugOf(path),
                    gender,
                    label: genderFacetDisplayName(gender)
                },
                matches: professional => doctorGenderOf(professional.gender) === gender
            })
        }
    }

    return candidates
}

function bucketByPrefecture(resolved: readonly FacetPage[]): Record<string, FacetBucket> {
    const byPrefecture: Record<string, FacetBucket> = {}
    const listOf: Record<FacetKind, keyof FacetBucket> = {
        specialty: 'specialties',
        language: 'languages',
        gender: 'genders',
        languageSpecialty: 'combinations'
    }
    for (const facet of resolved) {
        const bucket = byPrefecture[facet.prefectureSlug] ?? emptyFacetBucket()
        bucket[listOf[facet.kind]].push(facet)
        byPrefecture[facet.prefectureSlug] = bucket
    }

    for (const bucket of Object.values(byPrefecture)) {
        bucket.specialties.sort((left, right) => compareName(left.label, right.label))
        bucket.languages.sort((left, right) => compareName(left.label, right.label))
        bucket.combinations.sort((left, right) => (
            compareName(left.locale ?? '', right.locale ?? '') || compareName(left.label, right.label)
        ))
        // Female first, as on /search: the order of DOCTOR_GENDERS.
        bucket.genders.sort((left, right) => (
            DOCTOR_GENDERS.indexOf(left.gender ?? 'female') - DOCTOR_GENDERS.indexOf(right.gender ?? 'female')
        ))
    }
    return byPrefecture
}

export function buildFacetIndex(
    facilities: readonly FacetFacilitySource[]
): { facets: FacetPage[], byPrefecture: Record<string, FacetBucket> } {
    const facets = new Map<string, MutableFacet>()

    for (const facility of facilities) {
        if (facility.online === true) {
            continue
        }

        const address = facility.contact?.address
        const prefectureSlug = locationPrefectureSlug(address?.prefectureEn)
        const prefecturePath = prefectureHubPathFromSlug(prefectureSlug)
        if (!prefecturePath) {
            continue
        }

        const candidates = facetCandidates(
            prefectureSlug,
            prefecturePath,
            facility.healthcareProfessionals ?? [],
            facility.supportedLanguages ?? []
        )
        for (const candidate of candidates) {
            addToFacet(
                ensureFacet(facets, candidate.key, candidate.init),
                facility,
                matchingProfessionals(facility, candidate.matches),
                address ?? undefined,
                candidate.clinicMatches?.(facility) === true
            )
        }
    }

    const resolved = [...facets.values()]
        .map(finishFacet)
        .filter((facet): facet is FacetPage => !!facet)
        .sort((left, right) => (
            compareName(left.label, right.label) || compareName(left.prefectureEn, right.prefectureEn)
        ))

    return { facets: resolved, byPrefecture: bucketByPrefecture(resolved) }
}

export function facetPathsFromFacilities(facilities: readonly FacetFacilitySource[]): string[] {
    return buildFacetIndex(facilities).facets.map(facet => facet.path)
}

export function facetSitemapUrls(
    facilities: readonly FacetFacilitySource[]
): Array<{ loc: string, lastmod?: string }> {
    return buildFacetIndex(facilities).facets.map(facet => (
        facet.updatedDate ? { loc: facet.path, lastmod: facet.updatedDate } : { loc: facet.path }
    ))
}

export function attachProfessionalsToFacilities(
    facilities: readonly FacetFacilitySource[],
    professionals: readonly (FacetProfessional & { facilityIds?: string[] | null })[]
): FacetFacilitySource[] {
    const byFacility = new Map<string, FacetProfessional[]>()
    for (const professional of professionals) {
        for (const facilityId of professional.facilityIds ?? []) {
            const list = byFacility.get(facilityId) ?? []
            list.push(professional)
            byFacility.set(facilityId, list)
        }
    }

    return facilities.map(facility => ({
        ...facility,
        healthcareProfessionals: byFacility.get(facility.id) ?? facility.healthcareProfessionals ?? []
    }))
}
