/** What the session gate shows. */
export const CLINICS_SESSION_STATE = {
    loading: 'loading',
    signingIn: 'signingIn',
    ready: 'ready',
    error: 'error'
} as const

export type ClinicsSessionState = typeof CLINICS_SESSION_STATE[keyof typeof CLINICS_SESSION_STATE]

/** How an Auth0 error bears on the gate. */
export const CLINICS_AUTH_ERROR = {
    none: 'none',
    sessionEnded: 'sessionEnded',
    failed: 'failed'
} as const

export type ClinicsAuthError = typeof CLINICS_AUTH_ERROR[keyof typeof CLINICS_AUTH_ERROR]

// Auth0 codes that mean the session is over and signing in again will fix it.
const SESSION_ENDED_CODES = new Set([
    'login_required',
    'consent_required',
    'interaction_required',
    'missing_refresh_token',
    'invalid_grant'
])

/** Sorts Auth0's last error. Its OAuth code sits on `error`, as auth0-spa-js reports it. */
export function clinicsAuthError(error: unknown): ClinicsAuthError {
    if (error === undefined || error === null) {
        return CLINICS_AUTH_ERROR.none
    }
    const code = typeof error === 'object' && 'error' in error ? error.error : undefined
    return typeof code === 'string' && SESSION_ENDED_CODES.has(code)
        ? CLINICS_AUTH_ERROR.sessionEnded
        : CLINICS_AUTH_ERROR.failed
}

/**
 * The gate's state from Auth0's. Every page needs a signed-in clinic member, so a signed-out
 * visitor goes straight to sign in. Which clinics they may open is the API's answer, per page.
 * A token error never replaces a signed-in session: the call that failed reports it, and the
 * page keeps what the member typed.
 */
export function clinicsSessionState(input: {
    authLoading: boolean
    signInFailed: boolean
    authError: ClinicsAuthError
    authenticated: boolean
}): ClinicsSessionState {
    if (input.signInFailed) {
        return CLINICS_SESSION_STATE.error
    }
    if (input.authLoading) {
        return CLINICS_SESSION_STATE.loading
    }
    if (input.authenticated) {
        return CLINICS_SESSION_STATE.ready
    }
    return input.authError === CLINICS_AUTH_ERROR.failed
        ? CLINICS_SESSION_STATE.error
        : CLINICS_SESSION_STATE.signingIn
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
