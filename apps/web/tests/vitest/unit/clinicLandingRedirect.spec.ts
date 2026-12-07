import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalized } from 'vue-router'
import clinicLandingRedirect from '~/middleware/clinic-landing-redirect.global'
import { redirectOnceAt } from '~/utils/clinicLanding'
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

describe('redirectOnceAt', () => {
    type AfterEach = (landed: { fullPath: string }, from: unknown, failure?: unknown) => void

    function fakeRouter(current: string) {
        const hooks: AfterEach[] = []
        const router = {
            currentRoute: { value: { fullPath: current } },
            afterEach: (hook: AfterEach) => {
                hooks.push(hook)
                return () => hooks.splice(hooks.indexOf(hook), 1)
            }
        }
        return { router, hooks }
    }

    it('leaves at once when the visitor is already on the clinic page', () => {
        const replace = vi.fn()
        const { router } = fakeRouter('/clinic/fake-clinic')

        redirectOnceAt(router, '/clinic/fake-clinic', 'https://fake-clinic.example.test/', replace)

        expect(replace).toHaveBeenCalledWith('https://fake-clinic.example.test/')
    })

    it('leaves once the navigation to the clinic page commits, when the list arrived first', () => {
        const replace = vi.fn()
        const { router, hooks } = fakeRouter('/search')

        redirectOnceAt(router, '/clinic/fake-clinic', 'https://fake-clinic.example.test/', replace)
        expect(replace).not.toHaveBeenCalled()
        hooks[0]?.({ fullPath: '/clinic/fake-clinic' }, undefined, undefined)

        expect(replace).toHaveBeenCalledWith('https://fake-clinic.example.test/')
        expect(hooks).toHaveLength(0)
    })

    it('stays when a later navigation went somewhere else', () => {
        const replace = vi.fn()
        const { router, hooks } = fakeRouter('/search')

        redirectOnceAt(router, '/clinic/fake-clinic', 'https://fake-clinic.example.test/', replace)
        hooks[0]?.({ fullPath: '/about' }, undefined, undefined)

        expect(replace).not.toHaveBeenCalled()
        expect(hooks).toHaveLength(0)
    })
})
