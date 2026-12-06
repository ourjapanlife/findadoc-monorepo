import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import clinicLandingRedirect from '~/middleware/clinic-landing-redirect.global'
import { cachedHostedClinicIndex, hostedClinicIndex } from '~/utils/hostedClinicIndex'

function route(fullPath: string): RouteLocationNormalized {
    return { path: fullPath, fullPath } as unknown as RouteLocationNormalized
}

describe('the clinic landing redirect in the browser', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('opens a clinic page without waiting for the clinic list', async () => {
        const fetchMock = vi.fn(() => new Promise<Response>(() => undefined))
        vi.stubGlobal('fetch', fetchMock)

        const result = await Promise.race([
            clinicLandingRedirect(route('/clinic/tokyo/minato/fake-clinic--fake-id'), route('/')),
            new Promise(resolve => setTimeout(() => resolve('waited'), 200))
        ])

        expect(result).toBeUndefined()
        expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('asks for the clinic list with a cacheable GET', async () => {
        const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(
            JSON.stringify({ data: { clinicSites: [{ slug: 'fake-clinic', facilityId: 'fake-id', status: 'PREVIEW' }] } }),
            { status: 200 }
        ))
        vi.stubGlobal('fetch', fetchMock)

        const sites = await hostedClinicIndex('https://api.example.test/')

        expect(sites.map(site => site.slug)).toEqual(['fake-clinic'])
        expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('GET')
        expect(new URL(fetchMock.mock.calls[0]?.[0] ?? '').searchParams.get('query')).toContain('clinicSites')
        expect(cachedHostedClinicIndex('https://api.example.test/')?.map(site => site.slug)).toEqual(['fake-clinic'])
    })
})
