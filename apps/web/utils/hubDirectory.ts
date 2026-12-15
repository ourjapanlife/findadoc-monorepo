import prerenderCities from '#prerender-cities'
import { graphqlEndpoint } from '@findadoc/web-base/utils/graphqlEndpoint'
import { buildFacetIndex, emptyFacetBucket, type FacetBucket, type FacetPage } from './facetIndex'
import type { FacetIndexByPrefecture } from './directoryLinks'
import { parseLanguageSpecialtySegments, parsePrefectureSecondSegment } from './facetPath'
import { buildHubIndex, isIndexableCityHubPath, type HubCity, type HubPrefecture } from './hubIndex'
import { cityHubSlugToLoad } from './legacyCityHubs'
import { fetchCities, type CityOption } from '@findadoc/web-base/utils/cityOptions'
import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'
import type { Facility, HealthcareProfessional } from '@findadoc/graphql'
import { facilitySelection, professionalSelection } from '@findadoc/web-base/utils/graphqlSelection'

const PAGE_SIZE = 100
const LIVE_FETCH_TIMEOUT_MS = 10000

const FACILITIES_QUERY = `
    query HubFacilities($filters: FacilitySearchFilters!, $countFilters: FacilitySearchFilters!) {
        facilities(filters: $filters) {
            ${facilitySelection}
        }
        facilitiesTotalCount(filters: $countFilters)
    }
`

const PROFESSIONALS_QUERY = `
    query HubProfessionals($filters: HealthcareProfessionalSearchFilters!) {
        healthcareProfessionals(filters: $filters) {
            ${professionalSelection}
        }
    }
`

function directoryValues(
    directory: Record<string, FacilitySearchResult> | undefined | null
): FacilitySearchResult[] | undefined {
    if (directory === null || directory === undefined) {
        return undefined
    }
    return Object.values(directory)
}

async function directoryFromBundle(): Promise<FacilitySearchResult[] | undefined> {
    try {
        const mod = await import('#clinic-directory')
        return directoryValues((mod.default ?? mod) as Record<string, FacilitySearchResult>)
    } catch {
        return undefined
    }
}

async function graphqlPost<T>(query: string, variables: unknown): Promise<T | null> {
    try {
        const response = await fetch(graphqlEndpoint(), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ query, variables }),
            signal: AbortSignal.timeout(LIVE_FETCH_TIMEOUT_MS)
        })
        if (!response.ok) {
            return null
        }
        const json = await response.json() as { data?: T, errors?: unknown[] }
        if (json.errors?.length || !json.data) {
            return null
        }
        return json.data
    } catch {
        return null
    }
}

function chunkIds(ids: readonly string[], size: number): string[][] {
    const chunks: string[][] = []
    for (let index = 0; index < ids.length; index += size) {
        chunks.push([...ids.slice(index, index + size)])
    }
    return chunks
}

function joinFacilities(
    facilities: readonly Facility[],
    professionals: readonly HealthcareProfessional[]
): FacilitySearchResult[] {
    const byId = new Map(professionals.map(professional => [professional.id, professional]))
    const reverseIds = new Map<string, string[]>()

    for (const professional of professionals) {
        for (const facilityId of professional.facilityIds ?? []) {
            const ids = reverseIds.get(facilityId)
            if (ids) {
                ids.push(professional.id)
            } else {
                reverseIds.set(facilityId, [professional.id])
            }
        }
    }

    return facilities.map(facility => {
        const seen = new Set<string>()
        const healthcareProfessionals: HealthcareProfessional[] = []

        for (const id of [
            ...(facility.healthcareProfessionalIds ?? []),
            ...(reverseIds.get(facility.id) ?? [])
        ]) {
            if (seen.has(id)) {
                continue
            }
            seen.add(id)
            const professional = byId.get(id)
            if (professional) {
                healthcareProfessionals.push(professional)
            }
        }

        return { ...facility, healthcareProfessionals }
    })
}

async function fetchProfessionalsByIds(ids: readonly string[]): Promise<HealthcareProfessional[] | null> {
    if (!ids.length) {
        return []
    }

    const professionals: HealthcareProfessional[] = []

    for (const idsChunk of chunkIds(ids, PAGE_SIZE)) {
        const data = await graphqlPost<{ healthcareProfessionals?: HealthcareProfessional[] }>(
            PROFESSIONALS_QUERY,
            { filters: { ids: idsChunk, limit: PAGE_SIZE } }
        )
        if (!data) {
            return null
        }
        professionals.push(...(data.healthcareProfessionals ?? []))
    }

    const byId = new Map(professionals.map(professional => [professional.id, professional]))
    return ids
        .map(id => byId.get(id))
        .filter((professional): professional is HealthcareProfessional => !!professional)
}

async function fetchFacilitiesLive(): Promise<FacilitySearchResult[] | null> {
    const rows: Facility[] = []
    let totalCount: number

    for (let offset = 0; ; offset += PAGE_SIZE) {
        const data = await graphqlPost<{
            facilities?: Facility[]
            facilitiesTotalCount?: number
        }>(FACILITIES_QUERY, {
            filters: { limit: PAGE_SIZE, offset },
            countFilters: {}
        })
        if (!data) {
            return null
        }
        const page = data.facilities ?? []
        totalCount = data.facilitiesTotalCount ?? page.length
        rows.push(...page)
        if (!page.length || rows.length >= totalCount) {
            break
        }
    }

    const professionalIds = [...new Set(rows.flatMap(facility => facility.healthcareProfessionalIds ?? []))]
    const professionals = await fetchProfessionalsByIds(professionalIds)
    if (!professionals) {
        return null
    }
    return joinFacilities(rows, professionals)
}

export async function loadFacilityDirectory(): Promise<FacilitySearchResult[] | null> {
    if (import.meta.server) {
        // Bundled, not runtime config, so a prerendered route does not copy the directory.
        const fromBundle = await directoryFromBundle()
        if (fromBundle?.length) {
            return fromBundle
        }
    }

    return fetchFacilitiesLive()
}

type DirectoryIndexes = {
    hub: ReturnType<typeof buildHubIndex>
    facets: ReturnType<typeof buildFacetIndex>
}

let cachedIndexes: DirectoryIndexes | undefined
let indexesLoad: Promise<DirectoryIndexes | null> | undefined

function prerenderedCities(): CityOption[] | undefined {
    if (!import.meta.server) {
        return undefined
    }
    return prerenderCities.baked ? prerenderCities.cities : undefined
}

async function loadDirectoryIndexes(): Promise<DirectoryIndexes | null> {
    if (cachedIndexes) {
        return cachedIndexes
    }

    indexesLoad ??= (async () => {
        try {
            // Generate already fetched this list once. Another request per hub page
            // 429s production and then 404s the route Nitro is prerendering.
            const bakedCities = prerenderedCities()
            let officialCities: CityOption[]
            let citiesUnavailable = false
            if (bakedCities) {
                officialCities = bakedCities
            } else {
                try {
                    officialCities = await fetchCities()
                } catch (error) {
                    console.error('Loading cities for hubs failed', error)
                    officialCities = []
                    citiesUnavailable = true
                }
            }
            const facilities = await loadFacilityDirectory()
            if (!facilities?.length) {
                return null
            }
            const indexes = {
                hub: buildHubIndex(facilities, officialCities),
                facets: buildFacetIndex(facilities)
            }
            if (!citiesUnavailable) {
                cachedIndexes = indexes
            }
            return indexes
        } finally {
            if (!cachedIndexes) {
                indexesLoad = undefined
            }
        }
    })()

    return indexesLoad
}

export async function loadPrefectureHub(prefectureSlug: string): Promise<HubPrefecture | null> {
    const indexes = await loadDirectoryIndexes()
    return indexes?.hub.byPrefecture[prefectureSlug] ?? null
}

export async function loadCityHub(prefectureSlug: string, citySlug: string): Promise<HubCity | null> {
    const prefecture = await loadPrefectureHub(prefectureSlug)
    return prefecture?.cities.find(city => city.citySlug === citySlug) ?? null
}

/** Whether the city hub at `path` is indexable, or undefined when the directory could not be loaded. */
export async function loadCityHubIndexable(path: string): Promise<boolean | undefined> {
    const indexes = await loadDirectoryIndexes()
    return indexes ? isIndexableCityHubPath(indexes.hub.byPrefecture, path) : undefined
}

async function loadFacetIndex(): Promise<ReturnType<typeof buildFacetIndex> | null> {
    const indexes = await loadDirectoryIndexes()
    return indexes?.facets ?? null
}

function withoutFacilities(facet: FacetPage): Omit<FacetPage, 'facilities'> {
    return {
        kind: facet.kind,
        prefectureSlug: facet.prefectureSlug,
        prefectureEn: facet.prefectureEn,
        prefectureJa: facet.prefectureJa,
        path: facet.path,
        slug: facet.slug,
        specialty: facet.specialty,
        locale: facet.locale,
        gender: facet.gender,
        label: facet.label,
        professionalCount: facet.professionalCount,
        updatedDate: facet.updatedDate
    }
}

let cachedLinkCatalog: FacetIndexByPrefecture | undefined
let linkCatalogLoad: Promise<FacetIndexByPrefecture | null> | undefined

/**
 * Prefecture → specialty/language paths without nested facilities. Doctor pages
 * must use this (not `loadFacetIndex`) so prerender does not JSON-serialize the
 * whole directory into every `/doctor/…` payload.
 */
export async function loadFacetLinkCatalog(): Promise<FacetIndexByPrefecture | null> {
    if (cachedLinkCatalog) {
        return cachedLinkCatalog
    }

    linkCatalogLoad ??= (async () => {
        try {
            const index = await loadFacetIndex()
            if (!index) {
                return null
            }

            const byPrefecture: FacetIndexByPrefecture = {}
            for (const [slug, bucket] of Object.entries(index.byPrefecture)) {
                byPrefecture[slug] = {
                    specialties: bucket.specialties.map(withoutFacilities),
                    languages: bucket.languages.map(withoutFacilities),
                    genders: bucket.genders.map(withoutFacilities),
                    combinations: bucket.combinations.map(withoutFacilities)
                }
            }
            cachedLinkCatalog = byPrefecture
            return cachedLinkCatalog
        } finally {
            if (!cachedLinkCatalog) {
                linkCatalogLoad = undefined
            }
        }
    })()

    return linkCatalogLoad
}

export async function loadPrefectureFacets(
    prefectureSlug: string
): Promise<FacetBucket> {
    const index = await loadFacetIndex()
    return index?.byPrefecture[prefectureSlug] ?? emptyFacetBucket()
}

/** `/tokyo/english-speaking/dentistry`: the published combination, or null. */
async function loadLanguageSpecialtyFacet(
    prefectureSlug: string,
    languageSlug: string,
    specialtySlug: string
): Promise<{ type: 'facet', facet: FacetPage } | null> {
    if (!parseLanguageSpecialtySegments(languageSlug, specialtySlug)) {
        return null
    }
    const facets = await loadPrefectureFacets(prefectureSlug)
    const slug = `${languageSlug}/${specialtySlug}`
    const facet = facets.combinations.find(entry => entry.slug === slug)
    return facet ? { type: 'facet', facet } : null
}

export async function loadPrefectureLeaf(
    prefectureSlug: string,
    secondSlug: string,
    thirdSlug?: string
): Promise<{ type: 'city', city: HubCity } | { type: 'facet', facet: FacetPage } | null> {
    if (thirdSlug) {
        return loadLanguageSpecialtyFacet(prefectureSlug, secondSlug, thirdSlug)
    }

    const parsed = parsePrefectureSecondSegment(secondSlug)
    if (!parsed) {
        return null
    }

    if (parsed.kind !== 'city') {
        const facets = await loadPrefectureFacets(prefectureSlug)
        const lists = { specialty: facets.specialties, language: facets.languages, gender: facets.genders }
        const list = lists[parsed.kind]
        const facet = list.find(entry => entry.slug === parsed.slug)
        return facet ? { type: 'facet', facet } : null
    }

    const prefecture = await loadPrefectureHub(prefectureSlug)
    const published = new Set(prefecture?.cities.map(city => city.citySlug) ?? [])
    const citySlug = cityHubSlugToLoad(prefectureSlug, parsed.slug, published)
    const city = prefecture?.cities.find(entry => entry.citySlug === citySlug) ?? null
    return city ? { type: 'city', city } : null
}
