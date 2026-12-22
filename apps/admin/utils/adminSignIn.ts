import { watch } from 'vue'
import type { Ref, WatchStopHandle } from 'vue'
import { ADMIN_SESSION_STATE } from './adminSession'
import type { AdminSessionState } from './adminSession'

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

/** Runs `load` once at a time: a call while one is pending gets that same promise. */
export function singleFlight(load: () => Promise<void>): () => Promise<void> {
    let pending: Promise<void> | undefined

    return () => {
        pending ??= load().finally(() => {
            pending = undefined
        })
        return pending
    }
}

type SessionSources = {
    state: Ref<AdminSessionState>
    authenticated: Readonly<Ref<boolean>>
    scopesLoaded: () => boolean
}

type SessionActions = {
    signIn: () => Promise<void>
    loadScopes: () => Promise<void>
}

/**
 * Sends a signed-out visitor to sign in, and loads scopes once signed in. Signed in and still
 * loading share one gate state, so it watches Auth0's flag too: sign-in can settle after mount.
 */
export function watchAdminSession(sources: SessionSources, actions: SessionActions): WatchStopHandle {
    return watch([sources.state, sources.authenticated], async ([next, authenticated]) => {
        if (next === ADMIN_SESSION_STATE.signingIn) {
            await actions.signIn()
            return
        }
        if (next === ADMIN_SESSION_STATE.loading && authenticated && !sources.scopesLoaded()) {
            await actions.loadScopes()
        }
    }, { immediate: true })
}
