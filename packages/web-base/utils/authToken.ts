/** Resolves the bearer token for an API request, or undefined when nobody is signed in. */
export type AuthTokenProvider = () => Promise<string | undefined>

let provider: AuthTokenProvider | undefined

/**
 * Sign-in is opt-in per app. An app that signs people in registers its provider once, from a
 * plugin. The GraphQL client asks only this function, so it never imports a sign-in SDK, and
 * changing the identity provider changes the provider, not the client.
 */
export function setAuthTokenProvider(next: AuthTokenProvider | undefined): void {
    provider = next
}

/** The current bearer token. Apps with no provider send requests without one. */
export async function authBearerToken(): Promise<string | undefined> {
    return provider === undefined ? undefined : await provider()
}
