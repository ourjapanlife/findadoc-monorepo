import { hasAdminAppAccess } from './adminAccess'

/** What the app shows before any page: nothing renders until the session is `ready`. */
export const ADMIN_SESSION_STATE = {
    loading: 'loading',
    unconfigured: 'unconfigured',
    signingIn: 'signing-in',
    noAccess: 'no-access',
    error: 'error',
    ready: 'ready'
} as const

export type AdminSessionState = typeof ADMIN_SESSION_STATE[keyof typeof ADMIN_SESSION_STATE]

export type AdminSessionInput = {
    /** A client id is set, so Auth0 is installed. */
    configured: boolean
    authLoading: boolean
    authFailed: boolean
    authenticated: boolean
    /** Effective scopes: undefined until asked for, null when the API did not answer. */
    scopes: readonly string[] | null | undefined
}

/**
 * The session state for the gate. A signed-out visitor is sent to sign in. A signed-in user
 * without a moderation or admin scope sees "no access", and no page loads data.
 */
export function adminSessionState(input: AdminSessionInput): AdminSessionState {
    if (!input.configured) {
        return ADMIN_SESSION_STATE.unconfigured
    }
    if (input.authLoading) {
        return ADMIN_SESSION_STATE.loading
    }
    if (input.authFailed) {
        return ADMIN_SESSION_STATE.error
    }
    if (!input.authenticated) {
        return ADMIN_SESSION_STATE.signingIn
    }
    if (input.scopes === undefined) {
        return ADMIN_SESSION_STATE.loading
    }
    if (input.scopes === null) {
        return ADMIN_SESSION_STATE.error
    }

    return hasAdminAppAccess(input.scopes) ? ADMIN_SESSION_STATE.ready : ADMIN_SESSION_STATE.noAccess
}
