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
