import {
    combinationFacetLinks,
    relatedFacetLinks,
    siblingCityLinks,
    type RelatedCityLink,
    type RelatedFacetLink
} from '~/utils/directoryLinks'
import { hubFacetLabelSource, type HubFacetLabelSource } from '@findadoc/web-base/utils/hubLabels'
import { loadFacetLinkCatalog, loadPrefectureHub, type loadPrefectureLeaf } from '~/utils/hubDirectory'
import { useAsyncData } from '#imports'

export type DirectoryRelatedLinks = {
    prefectureSpecialties: ({ path: string } & HubFacetLabelSource)[]
    prefectureLanguages: ({ path: string } & HubFacetLabelSource)[]
    siblingCities: RelatedCityLink[]
    /** Language × specialty pages to link from this page. */
    combinations: ({ path: string } & HubFacetLabelSource)[]
    samePlace: RelatedFacetLink[]
    nearbySame: RelatedFacetLink[]
}

type DirectoryLeaf = NonNullable<Awaited<ReturnType<typeof loadPrefectureLeaf>>>

/**
 * Related directory chips for city and facet pages. Matching rules live in
 * `directoryLinks` so templates do not hardcode nearby-prefecture or sibling-city logic.
 */
export async function useDirectoryRelatedLinks(leaf: DirectoryLeaf) {
    const key = leaf.type === 'city'
        ? `city-related:${leaf.city.path}`
        : `related-facets:${leaf.facet.path}`

    const { data } = await useAsyncData(key, async (): Promise<DirectoryRelatedLinks> => {
        const catalog = await loadFacetLinkCatalog()
        const linkOf = (facet: { path: string } & HubFacetLabelSource) => ({
            path: facet.path,
            ...hubFacetLabelSource(facet)
        })

        if (leaf.type === 'city') {
            const bucket = catalog?.[leaf.city.prefectureSlug]
            const prefecture = await loadPrefectureHub(leaf.city.prefectureSlug)
            return {
                prefectureSpecialties: (bucket?.specialties ?? []).map(facet => ({
                    path: facet.path,
                    ...hubFacetLabelSource(facet)
                })),
                prefectureLanguages: (bucket?.languages ?? []).map(facet => ({
                    path: facet.path,
                    ...hubFacetLabelSource(facet)
                })),
                siblingCities: siblingCityLinks(leaf.city, prefecture?.cities ?? []),
                combinations: combinationFacetLinks(bucket).map(linkOf),
                samePlace: [],
                nearbySame: []
            }
        }

        const related = relatedFacetLinks(leaf.facet, catalog ?? {})
        const bucket = catalog?.[leaf.facet.prefectureSlug]
        // A language page links its specialties in that language, a specialty page its languages.
        const combinations = leaf.facet.kind === 'language' || leaf.facet.kind === 'specialty'
            ? combinationFacetLinks(bucket, {
                locale: leaf.facet.kind === 'language' ? leaf.facet.locale : undefined,
                specialty: leaf.facet.kind === 'specialty' ? leaf.facet.specialty : undefined
            })
            : []
        return {
            prefectureSpecialties: [],
            prefectureLanguages: [],
            siblingCities: [],
            combinations: combinations.map(linkOf),
            ...related
        }
    })

    return data
}
