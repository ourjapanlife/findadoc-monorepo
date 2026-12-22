import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { DIRECTORY_GC_TIME_MS, DIRECTORY_STALE_TIME_MS } from '@findadoc/web-base/utils/queryClient'
import { queryKeys } from '@findadoc/web-base/utils/queryKeys'
import { fetchSearchDirectory } from '@findadoc/web-base/utils/searchDirectoryQuery'
import { seedSearchDirectoryFromSnapshot } from '@findadoc/web-base/utils/searchDirectorySnapshot'

/**
 * The public directory read that /search filters in the browser. Every caller shares
 * one vue-query entry, so /search and the "Add a doctor" facility picker load it once, and
 * filtering it runs no request. The build's snapshot fills it first when it arrives before the
 * API does, and the API answer replaces it.
 *
 * `enabled` lets a page wait until the directory is needed: the picker loads it only once a
 * visitor starts searching. A directory already in the cache is used either way.
 */
export function useSearchDirectoryQuery(options: { enabled?: MaybeRefOrGetter<boolean> } = {}) {
    const queryClient = useQueryClient()
    const enabled = computed(() => import.meta.client && (toValue(options.enabled) ?? true))

    if (import.meta.client) {
        watch(enabled, isEnabled => {
            if (isEnabled) void seedSearchDirectoryFromSnapshot(queryClient)
        }, { immediate: true })
    }

    return useQuery({
        queryKey: queryKeys.searchDirectory(),
        queryFn: ({ signal }) => fetchSearchDirectory(signal),
        staleTime: DIRECTORY_STALE_TIME_MS,
        gcTime: DIRECTORY_GC_TIME_MS,
        // Read in the browser only. A prerendered page ships the skeleton, not a stale directory.
        enabled
    })
}
