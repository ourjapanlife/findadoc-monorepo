import type { QueryClient } from '@tanstack/vue-query'
import { ref, type Ref } from 'vue'
import type { Facility, HealthcareProfessional } from '@findadoc/graphql'
// Relative imports: nuxt.config.ts loads this file through utils/nuxt, before the ~ alias exists.
import { queryKeys } from '@findadoc/web-base/utils/queryKeys'
import type { SearchDirectory } from '@findadoc/web-base/utils/searchDirectoryQuery'

/**
 * The directory as the last `nuxi generate` saw it, served from the site's CDN.
 * /search shows it at once and refreshes from the API in the background. When the API is
 * down, visitors still get the directory as of the last deploy.
 */
export const SEARCH_DIRECTORY_SNAPSHOT_PATH = '/_directory/search.json'

/** Bump when the file's shape changes, so an old file in a browser cache is ignored. */
export const SEARCH_DIRECTORY_SNAPSHOT_VERSION = 1

export interface SearchDirectorySnapshotFile {
    version: number
    /** ISO time of the build that wrote the file. */
    generatedAt: string
    facilities: Facility[]
    professionals: HealthcareProfessional[]
}

export interface SearchDirectorySnapshot {
    directory: SearchDirectory
    /** When the data was read from the API, in ms. vue-query treats it as that old. */
    updatedAt: number
}

/** Checks a downloaded file. Anything that is not the current shape is ignored. */
export function parseSearchDirectorySnapshot(value: unknown): SearchDirectorySnapshot | null {
    if (value === null || typeof value !== 'object') {
        return null
    }

    const file = value as Partial<SearchDirectorySnapshotFile>
    const updatedAt = typeof file.generatedAt === 'string' ? Date.parse(file.generatedAt) : Number.NaN
    if (file.version !== SEARCH_DIRECTORY_SNAPSHOT_VERSION
      || !Array.isArray(file.facilities)
      || !Array.isArray(file.professionals)
      || !Number.isFinite(updatedAt)) {
        return null
    }

    return { directory: { facilities: file.facilities, professionals: file.professionals }, updatedAt }
}

/** How long the snapshot may take to download and read before search stops waiting for it. */
export const SEARCH_DIRECTORY_SNAPSHOT_DEADLINE_MS = 15_000

/**
 * Downloads the snapshot. A missing file (dev, a preview build) or a bad one is null. A download
 * that did not finish, such as offline or past the deadline, is undefined, so a later attempt can
 * try again. The deadline matters: while the download is pending, search shows no error or Retry.
 */
export async function fetchSearchDirectorySnapshot(
    deadlineMs = SEARCH_DIRECTORY_SNAPSHOT_DEADLINE_MS
): Promise<SearchDirectorySnapshot | null | undefined> {
    const signal = AbortSignal.timeout(deadlineMs)
    let response: Response
    try {
        response = await fetch(SEARCH_DIRECTORY_SNAPSHOT_PATH, { headers: { accept: 'application/json' }, signal })
    } catch {
        return undefined
    }
    if (!response.ok) {
        return null
    }
    try {
        return parseSearchDirectorySnapshot(await response.json())
    } catch {
        return undefined
    }
}

const seededClients = new WeakSet<QueryClient>()

const snapshotDownloads = new WeakMap<QueryClient, Ref<boolean>>()

function snapshotDownload(queryClient: QueryClient): Ref<boolean> {
    let downloading = snapshotDownloads.get(queryClient)
    if (downloading === undefined) {
        downloading = ref(false)
        snapshotDownloads.set(queryClient, downloading)
    }
    return downloading
}

/** True while the snapshot is downloading, so the page keeps loading instead of reporting the API failure. */
export function searchDirectorySnapshotPending(queryClient: QueryClient): Readonly<Ref<boolean>> {
    return snapshotDownload(queryClient)
}

/**
 * Puts the snapshot in the search directory query once per app, unless the API has already
 * answered. It carries the build time, so vue-query treats it as stale and the API
 * read still replaces it. A download that did not finish is tried again on the next call.
 */
export async function seedSearchDirectoryFromSnapshot(
    queryClient: QueryClient,
    fetchSnapshot: () => Promise<SearchDirectorySnapshot | null | undefined> = fetchSearchDirectorySnapshot
): Promise<void> {
    const key = queryKeys.searchDirectory()
    const downloading = snapshotDownload(queryClient)
    if (seededClients.has(queryClient) || downloading.value || queryClient.getQueryData(key) !== undefined) {
        return
    }

    downloading.value = true
    let snapshot: SearchDirectorySnapshot | null | undefined
    try {
        snapshot = await fetchSnapshot()
    } finally {
        downloading.value = false
    }
    if (snapshot === undefined) {
        return
    }
    seededClients.add(queryClient)
    if (snapshot === null || queryClient.getQueryData(key) !== undefined) {
        return
    }

    queryClient.setQueryData<SearchDirectory>(key, snapshot.directory, { updatedAt: snapshot.updatedAt })
}
