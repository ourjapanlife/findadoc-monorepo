import { computed } from 'vue'
import type { HealthcareProfessional } from '@findadoc/graphql'
import { useNearMeStore } from '~/stores/nearMeStore'
import { SEARCH_RESULTS_PER_PAGE, useSearchResultsStore } from '~/stores/searchResultsStore'
import { NEAR_ME_SORT, sortByDistance } from '~/utils/nearMe'
import { filterDirectory, type FacilitySearchResult } from '~/utils/searchDirectory'
import { useSearchDirectoryQuery } from '~/composables/useSearchDirectoryQuery'
import { useJapanNow } from '~/composables/useJapanNow'
import { availableOpenTimesFor, sortByOpenTime } from '~/utils/searchOpenTime'

/**
 * The /search directory and the results built from it (#242).
 *
 * Every component that calls this shares one vue-query read, so the directory loads once and
 * a filter change runs no request. The store holds the filters; this holds the server data.
 *
 * The build's snapshot fills the results first when it arrives before the API does, and the
 * API answer replaces it.
 */
export function useSearchDirectory() {
    const store = useSearchResultsStore()
    const nearMe = useNearMeStore()
    const query = useSearchDirectoryQuery()

    const facilities = computed(() => query.data.value?.facilities ?? [])
    const professionals = computed(() => query.data.value?.professionals ?? [])
    const hasDirectory = computed(() => query.data.value !== undefined)

    /*
     * A failed background refresh keeps the results on screen. Only a directory that never
     * loaded shows the error. A retry after an error shows the skeleton again while it runs.
     */
    const isLoading = computed(() => !hasDirectory.value && (query.isPending.value || query.isFetching.value))
    const hasLoadError = computed(() => !hasDirectory.value && query.isError.value && !query.isFetching.value)

    const filteredResults = computed<FacilitySearchResult[]>(() =>
        filterDirectory(facilities.value, professionals.value, store.filters))

    /*
     * The care services offered by clinics that match everything else in the search (place,
     * language, more filters), so the picker hides a care area or service that would show nothing.
     * New areas stay out of the picker until moderators record a service in that place.
     */
    const offeredCareServices = computed(() => {
        const withoutCare = { ...store.filters, specialtyGroup: undefined, specialties: undefined, careServices: undefined }
        return new Set(filterDirectory(facilities.value, professionals.value, withoutCare)
            .flatMap(facility => facility.careServices ?? []))
    })

    /** The open times at least one matching clinic is open for. Open now and All clinics always show. */
    const availableOpenTimes = computed(() => availableOpenTimesFor(filteredResults.value))

    /** True while results are in distance order: the visitor chose it and a position is known. */
    const isSortedByDistance = computed(() => store.sort === NEAR_ME_SORT && nearMe.position !== undefined)

    /*
     * "Near me" orders the filtered results and removes none, so it combines with every filter.
     * Without a position yet (a shared `?sort=near` link), the directory order stands.
     */
    const japanNow = useJapanNow()

    /*
     * Then the "Open" pill orders them into open, unknown, and closed, keeping the order inside each
     * group, so a distance sort still holds. It removes nobody.
     */
    const searchResultsList = computed<FacilitySearchResult[]>(() => {
        const origin = nearMe.position
        const ordered = isSortedByDistance.value && origin
            ? sortByDistance(filteredResults.value, origin)
            : filteredResults.value
        return sortByOpenTime(ordered, store.selectedOpenTime, japanNow.value)
    })

    const totalResults = computed(() => searchResultsList.value.length)

    const paginatedResults = computed(() =>
        searchResultsList.value.slice(0, store.currentPage * SEARCH_RESULTS_PER_PAGE))
    const hasMore = computed(() => paginatedResults.value.length < totalResults.value)

    function loadMore() {
        if (hasMore.value) {
            store.currentPage++
        }
    }

    const professionalsById = computed(() =>
        new Map(professionals.value.map(professional => [professional.id, professional])))

    /**
     * Resolved from the current results first, then from the whole directory: a shared link
     * to a facility should still open even when the link's filters exclude every professional
     * there. Either way the panel lists everyone at the facility. It puts the doctors who match
     * first and dims the rest, rather than hiding them (#336).
     */
    const activeFacility = computed<FacilitySearchResult | undefined>(() => {
        const id = store.activeFacilityId
        if (!id) return undefined

        const facility = searchResultsList.value.find(candidate => candidate.id === id)
          ?? facilities.value.find(candidate => candidate.id === id)
        if (!facility) return undefined

        const healthcareProfessionals = (facility.healthcareProfessionalIds ?? [])
            .map(professionalId => professionalsById.value.get(professionalId))
            .filter((professional): professional is HealthcareProfessional => professional !== undefined)
        return { ...facility, healthcareProfessionals }
    })

    /** Retry after a failed load. */
    async function reloadDirectory(): Promise<void> {
        await query.refetch()
    }

    return {
        isLoading,
        isReady: hasDirectory,
        hasLoadError,
        reloadDirectory,
        searchResultsList,
        isSortedByDistance,
        paginatedResults,
        totalResults,
        hasMore,
        loadMore,
        activeFacility,
        offeredCareServices,
        availableOpenTimes
    }
}
