/** What the session gate shows. */
export const CLINICS_SESSION_STATE = {
    loading: 'loading',
    signingIn: 'signingIn',
    ready: 'ready',
    error: 'error'
} as const

export type ClinicsSessionState = typeof CLINICS_SESSION_STATE[keyof typeof CLINICS_SESSION_STATE]

/**
 * The gate's state from Auth0's. Every page needs a signed-in clinic member, so a signed-out
 * visitor goes straight to sign in. Which clinics they may open is the API's answer, per page.
 */
export function clinicsSessionState(input: {
    authLoading: boolean
    authFailed: boolean
    authenticated: boolean
}): ClinicsSessionState {
    if (input.authFailed) {
        return CLINICS_SESSION_STATE.error
    }
    if (input.authLoading) {
        return CLINICS_SESSION_STATE.loading
    }
    return input.authenticated ? CLINICS_SESSION_STATE.ready : CLINICS_SESSION_STATE.signingIn
}

/**
 * Starts the Auth0 redirect. Resolves false when Auth0 rejects before leaving the page, for
 * example when storage is blocked, so the gate can show its error instead of waiting.
 */
export async function startSignIn(redirect: () => Promise<void>): Promise<boolean> {
    try {
        await redirect()
        return true
    } catch {
        return false
    }
}
