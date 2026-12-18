import { describe, expect, it } from 'vitest'
import {
    CLINICS_AUTH_ERROR,
    CLINICS_SESSION_STATE,
    clinicsAuthError,
    clinicsSessionState,
    startSignIn
} from '../utils/clinicsSignIn'

const signedOut = {
    authLoading: false,
    signInFailed: false,
    authError: CLINICS_AUTH_ERROR.none,
    authenticated: false
}

describe('the clinics session gate', () => {
    it('waits while Auth0 checks the session', () => {
        expect(clinicsSessionState({ ...signedOut, authLoading: true }))
            .toBe(CLINICS_SESSION_STATE.loading)
    })

    it('sends a signed-out visitor to sign in, and shows a signed-in one the app', () => {
        expect(clinicsSessionState(signedOut)).toBe(CLINICS_SESSION_STATE.signingIn)
        expect(clinicsSessionState({ ...signedOut, authenticated: true }))
            .toBe(CLINICS_SESSION_STATE.ready)
    })

    it('shows the error when the sign-in redirect could not start, even while loading', () => {
        expect(clinicsSessionState({ ...signedOut, authLoading: true, signInFailed: true }))
            .toBe(CLINICS_SESSION_STATE.error)
    })

    it('keeps a signed-in member on the page when a token call fails', () => {
        for (const authError of [CLINICS_AUTH_ERROR.sessionEnded, CLINICS_AUTH_ERROR.failed]) {
            expect(clinicsSessionState({ ...signedOut, authenticated: true, authError }))
                .toBe(CLINICS_SESSION_STATE.ready)
        }
    })

    it('signs in again when the session ended, and shows the error when sign-in failed', () => {
        expect(clinicsSessionState({ ...signedOut, authError: CLINICS_AUTH_ERROR.sessionEnded }))
            .toBe(CLINICS_SESSION_STATE.signingIn)
        expect(clinicsSessionState({ ...signedOut, authError: CLINICS_AUTH_ERROR.failed }))
            .toBe(CLINICS_SESSION_STATE.error)
    })

    it('reports whether the Auth0 redirect started', async () => {
        await expect(startSignIn(() => Promise.resolve())).resolves.toBe(true)
        await expect(startSignIn(() => Promise.reject(new Error('storage blocked')))).resolves.toBe(false)
    })
})

describe('sorting Auth0 errors', () => {
    it('reads no error as none', () => {
        expect(clinicsAuthError(undefined)).toBe(CLINICS_AUTH_ERROR.none)
        expect(clinicsAuthError(null)).toBe(CLINICS_AUTH_ERROR.none)
    })

    it('reads an expired or missing session as ended', () => {
        for (const code of ['login_required', 'consent_required', 'missing_refresh_token', 'invalid_grant']) {
            expect(clinicsAuthError(Object.assign(new Error(code), { error: code })))
                .toBe(CLINICS_AUTH_ERROR.sessionEnded)
        }
    })

    it('reads a cancelled sign-in or an unknown error as failed', () => {
        expect(clinicsAuthError(Object.assign(new Error('denied'), { error: 'access_denied' })))
            .toBe(CLINICS_AUTH_ERROR.failed)
        expect(clinicsAuthError(new Error('network'))).toBe(CLINICS_AUTH_ERROR.failed)
    })
})
