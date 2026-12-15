import { computed } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'
import type { CareService, HealthcareProfessional } from '@findadoc/graphql'
import { useNearMeStore } from '~/stores/nearMeStore'
import { SEARCH_RESULTS_PER_PAGE, useSearchResultsStore } from '~/stores/searchResultsStore'
import { NEAR_ME_SORT, sortByDistance } from '@findadoc/web-base/utils/nearMe'
import { filterDirectory, offeredCare, type FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'
import { useSearchDirectoryQuery } from '@findadoc/web-base/composables/useSearchDirectoryQuery'
import { searchDirectorySnapshotPending, seedSearchDirectoryFromSnapshot } from '@findadoc/web-base/utils/searchDirectorySnapshot'
import { useJapanNow } from '~/composables/useJapanNow'
import { availableOpenTimesFor, sortByOpenTime } from '@findadoc/web-base/utils/searchOpenTime'

/**
 * The /search directory and the results built from it.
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
    const queryClient = useQueryClient()
    const query = useSearchDirectoryQuery()
    const snapshotPending = searchDirectorySnapshotPending(queryClient)

    const facilities = computed(() => query.data.value?.facilities ?? [])
    const professionals = computed(() => query.data.value?.professionals ?? [])
    const hasDirectory = computed(() => query.data.value !== undefined)

    /*
     * A failed background refresh keeps the results on screen. Only a directory that never
     * loaded shows the error, and only once the snapshot has stopped downloading too. A retry
     * after an error shows the skeleton again while it runs. Offline, vue-query pauses the read,
     * so the page says it is offline instead of loading for ever.
     */
    const isOffline = computed(() => !hasDirectory.value && !snapshotPending.value
      && query.fetchStatus.value === 'paused')
    const isLoading = computed(() => !hasDirectory.value && !isOffline.value
      && (query.isPending.value || query.isFetching.value || snapshotPending.value))
    const hasLoadError = computed(() => !hasDirectory.value && query.isError.value && !query.isFetching.value
      && !snapshotPending.value)

    const filteredResults = computed<FacilitySearchResult[]>(() =>
        filterDirectory(facilities.value, professionals.value, store.filters))

    /*
     * The specialties and services that clinics matching everything else in the search (place, language,
     * more filters) still offer, so the picker hides a choice that would show nothing. New care areas stay
     * out of the picker until moderators record a service there. Undefined until the directory loads.
     */
    const offered = computed(() => hasDirectory.value
        ? offeredCare(facilities.value, professionals.value, store.filters)
        : undefined)
    const offeredSpecialties = computed(() => offered.value?.specialties)
    const offeredCareServices = computed(() => offered.value?.services ?? new Set<CareService>())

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
     * first and dims the rest, rather than hiding them.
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

    /** Retry after a failed load, from the snapshot as well when it did not download. */
    async function reloadDirectory(): Promise<void> {
        void seedSearchDirectoryFromSnapshot(queryClient)
        await query.refetch()
    }

    return {
        isLoading,
        isOffline,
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
        offeredSpecialties,
        offeredCareServices,
        availableOpenTimes
    }
}
