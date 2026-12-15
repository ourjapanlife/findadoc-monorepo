/** Same tenant and API as the site. The admin app has its own Auth0 application (client id). */
export const AUTH0_DOMAIN = 'findadoc.jp.auth0.com'
export const AUTH0_API_AUDIENCE = 'findadoc'

/**
 * Production restores a reload through the Auth0 iframe. Localhost cannot: that cookie is
 * third-party there. Only a local origin keeps tokens in localStorage.
 */
export function auth0CacheLocation(origin: string): 'memory' | 'localstorage' {
    let host: string
    try {
        host = new URL(origin).hostname
    } catch {
        return 'memory'
    }

    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ? 'localstorage' : 'memory'
}

/** The client id from `NUXT_PUBLIC_AUTH0_CLIENT_ID`, or null when it is not set. */
export function auth0ClientId(value: unknown): string | null {
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

/** Options for `createAuth0`. Auth0 sends the user back to this app's origin. */
export function auth0ClientOptions(clientId: string, origin: string) {
    return {
        domain: AUTH0_DOMAIN,
        clientId,
        cacheLocation: auth0CacheLocation(origin),
        authorizationParams: {
            audience: AUTH0_API_AUDIENCE,
            // eslint-disable-next-line camelcase -- Auth0's parameter name
            redirect_uri: origin
        }
    }
}

/** Where to return after sign-in: a path on this app, never another origin. */
export function safeReturnPath(path: string | null | undefined): string {
    if (path === null || path === undefined || !path.startsWith('/') || path.startsWith('//')) {
        return '/'
    }

    return path
}
