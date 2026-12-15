import { describe, expect, it } from 'vitest'
import { ADMIN_SESSION_STATE, adminSessionState, type AdminSessionInput } from '../utils/adminSession'

const signedIn: AdminSessionInput = {
    configured: true,
    authLoading: false,
    authFailed: false,
    authenticated: true,
    scopes: ['read:submissions']
}

describe('admin session gate', () => {
    it('renders pages only for a signed-in moderator or admin', () => {
        expect(adminSessionState(signedIn)).toBe(ADMIN_SESSION_STATE.ready)
    })

    it('sends a signed-out visitor to sign in', () => {
        expect(adminSessionState({ ...signedIn, authenticated: false, scopes: undefined })).toBe(ADMIN_SESSION_STATE.signingIn)
    })

    it('shows no access to a signed-in user without a moderation or admin scope', () => {
        expect(adminSessionState({ ...signedIn, scopes: ['read:facilities', 'read:profile'] })).toBe(ADMIN_SESSION_STATE.noAccess)
    })

    it('waits for Auth0 and for the scopes before deciding', () => {
        expect(adminSessionState({ ...signedIn, authLoading: true })).toBe(ADMIN_SESSION_STATE.loading)
        expect(adminSessionState({ ...signedIn, scopes: undefined })).toBe(ADMIN_SESSION_STATE.loading)
    })

    it('shows an error when sign-in or the API fails, and never the pages', () => {
        expect(adminSessionState({ ...signedIn, authFailed: true })).toBe(ADMIN_SESSION_STATE.error)
        expect(adminSessionState({ ...signedIn, scopes: null })).toBe(ADMIN_SESSION_STATE.error)
    })

    it('says sign-in is not set up when the build has no client id', () => {
        expect(adminSessionState({ ...signedIn, configured: false })).toBe(ADMIN_SESSION_STATE.unconfigured)
    })
})
