import { describe, expect, it } from 'vitest'
import { CLINICS_SESSION_STATE, clinicsSessionState, startSignIn } from '../utils/clinicsSignIn'

describe('the clinics session gate', () => {
    it('waits while Auth0 checks the session', () => {
        expect(clinicsSessionState({ authLoading: true, authFailed: false, authenticated: false }))
            .toBe(CLINICS_SESSION_STATE.loading)
    })

    it('sends a signed-out visitor to sign in, and shows a signed-in one the app', () => {
        expect(clinicsSessionState({ authLoading: false, authFailed: false, authenticated: false }))
            .toBe(CLINICS_SESSION_STATE.signingIn)
        expect(clinicsSessionState({ authLoading: false, authFailed: false, authenticated: true }))
            .toBe(CLINICS_SESSION_STATE.ready)
    })

    it('shows the error when sign-in failed, even while loading', () => {
        expect(clinicsSessionState({ authLoading: true, authFailed: true, authenticated: false }))
            .toBe(CLINICS_SESSION_STATE.error)
    })

    it('reports whether the Auth0 redirect started', async () => {
        await expect(startSignIn(() => Promise.resolve())).resolves.toBe(true)
        await expect(startSignIn(() => Promise.reject(new Error('storage blocked')))).resolves.toBe(false)
    })
})
