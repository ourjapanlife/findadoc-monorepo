import { graphqlEndpoint } from './graphqlEndpoint.ts'
import { clinicLandingPath, clinicPageLocaleCodes, type HostedClinicRef } from './clinicLanding.ts'

const INDEX_QUERY = `query ClinicSites {
  clinicSites {
    slug
    facilityId
    status
    shareImagePath
    localeCodes
  }
}`

const INDEX_TTL_MS = 30_000

const INDEX_TIMEOUT_MS = 4000

let indexCache: { at: number, endpoint: string, sites: HostedClinicRef[] } | undefined

let indexLoad: { endpoint: string, sites: Promise<HostedClinicRef[]> } | undefined

/**
 * The browser asks with a GET, which the CDN can cache like the other public reads. A server
 * (the prerender and the sitemap route) keeps POST, so it reads the API and not an edge copy.
 */
function indexRequest(endpoint: string): { url: string, init: RequestInit } {
    const signal = AbortSignal.timeout(INDEX_TIMEOUT_MS)
    if (import.meta.client) {
        const url = new URL(endpoint)
        url.searchParams.set('query', INDEX_QUERY.replace(/\s+/g, ' ').trim())
        return { url: url.toString(), init: { method: 'GET', headers: { accept: 'application/json' }, signal } }
    }
    return {
        url: endpoint,
        init: {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ query: INDEX_QUERY }),
            signal
        }
    }
}

async function fetchHostedClinicIndex(endpoint: string): Promise<HostedClinicRef[] | undefined> {
    const { url, init } = indexRequest(endpoint)
    const response = await fetch(url, init)
    if (!response.ok) {
        return undefined
    }
    const body = await response.json() as {
        data?: { clinicSites?: HostedClinicRef[] }
        errors?: unknown[]
    }
    if ((body.errors?.length ?? 0) > 0 || body.data?.clinicSites === undefined) {
        return undefined
    }
    return body.data.clinicSites.filter(site => typeof site.slug === 'string' && site.slug.length > 0)
}

/** A failed fetch keeps the last good list, or an empty one, so a redirect check never throws. */
async function refreshHostedClinicIndex(endpoint: string, at: number): Promise<HostedClinicRef[]> {
    let sites: HostedClinicRef[] | undefined
    try {
        sites = await fetchHostedClinicIndex(endpoint)
    } catch {
        sites = undefined
    }

    const previous = indexCache?.endpoint === endpoint ? indexCache.sites : []
    indexCache = { at, endpoint, sites: sites ?? previous }
    return indexCache.sites
}

/**
 * Preview and published clinics. Drafts are already omitted by the API.
 * Cached for 30 seconds per endpoint, and one request at a time.
 */
export async function hostedClinicIndex(endpoint = graphqlEndpoint()): Promise<HostedClinicRef[]> {
    const now = Date.now()
    if (indexCache !== undefined && indexCache.endpoint === endpoint && now - indexCache.at < INDEX_TTL_MS) {
        return indexCache.sites
    }
    if (indexLoad?.endpoint === endpoint) {
        return indexLoad.sites
    }

    const sites: Promise<HostedClinicRef[]> = refreshHostedClinicIndex(endpoint, now).finally(() => {
        if (indexLoad?.sites === sites) {
            indexLoad = undefined
        }
    })
    indexLoad = { endpoint, sites }
    return sites
}

/**
 * The list this page loaded for the endpoint in the last 30 seconds, or undefined. An older list
 * may name a clinic that has gone back to draft, so it is refreshed before anyone is sent away.
 */
export function cachedHostedClinicIndex(endpoint = graphqlEndpoint()): HostedClinicRef[] | undefined {
    if (indexCache?.endpoint !== endpoint || Date.now() - indexCache.at >= INDEX_TTL_MS) {
        return undefined
    }
    return indexCache.sites
}

/** Published clinic pages with the site locales each one exists in. */
export function publishedClinicPages(sites: readonly HostedClinicRef[]): Array<{ path: string, localeCodes: string[] }> {
    return sites
        .filter(site => site.status === 'PUBLISHED')
        .map(site => ({ path: clinicLandingPath(site.slug), localeCodes: clinicPageLocaleCodes(site.localeCodes) }))
}
