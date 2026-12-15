import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { ADMIN_SESSION_STATE } from '../utils/adminSession'
import type { AdminSessionState } from '../utils/adminSession'
import { singleFlight, startSignIn, watchAdminSession } from '../utils/adminSignIn'

describe('startSignIn', () => {
    it('reports success when the redirect starts', async () => {
        const redirect = vi.fn(() => Promise.resolve())

        await expect(startSignIn(redirect)).resolves.toBe(true)
        expect(redirect).toHaveBeenCalledOnce()
    })

    it('reports failure instead of throwing when the redirect is rejected', async () => {
        const redirect = vi.fn(() => Promise.reject(new Error('storage blocked')))

        await expect(startSignIn(redirect)).resolves.toBe(false)
    })
})

describe('singleFlight', () => {
    it('starts one load while a load is pending', async () => {
        let finish = () => {}
        const load = vi.fn(() => new Promise<void>(resolve => {
            finish = resolve
        }))
        const run = singleFlight(load)

        const first = run()
        const second = run()
        finish()
        await Promise.all([first, second])

        expect(load).toHaveBeenCalledOnce()
    })

    it('starts a new load after the last one settled', async () => {
        const load = vi.fn(() => Promise.reject(new Error('offline')))
        const run = singleFlight(load)

        await expect(run()).rejects.toThrow('offline')
        await expect(run()).rejects.toThrow('offline')

        expect(load).toHaveBeenCalledTimes(2)
    })
})

describe('watchAdminSession', () => {
    function setUp(initial: AdminSessionState, signedIn: boolean) {
        const state = ref<AdminSessionState>(initial)
        const authenticated = ref(signedIn)
        const signIn = vi.fn(() => Promise.resolve())
        const loadScopes = vi.fn(() => Promise.resolve())
        const stop = watchAdminSession({ state, authenticated, scopesLoaded: () => false }, { signIn, loadScopes })
        return { state, authenticated, signIn, loadScopes, stop }
    }

    it('loads scopes when Auth0 finishes signing in after mount', async () => {
        const session = setUp(ADMIN_SESSION_STATE.loading, false)
        expect(session.loadScopes).not.toHaveBeenCalled()

        // The gate state stays loading; only Auth0's flag changes.
        session.authenticated.value = true
        await nextTick()

        expect(session.loadScopes).toHaveBeenCalledOnce()
        session.stop()
    })

    it('sends a signed-out visitor to sign in and loads nothing', () => {
        const session = setUp(ADMIN_SESSION_STATE.signingIn, false)

        expect(session.signIn).toHaveBeenCalledOnce()
        expect(session.loadScopes).not.toHaveBeenCalled()
        session.stop()
    })
})
