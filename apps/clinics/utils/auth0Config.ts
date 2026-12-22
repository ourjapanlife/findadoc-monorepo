/**
 * The site's Auth0 application, until sign-in moves to Cognito. Its allowed callback, logout,
 * and web origins list the admin and clinics apps' origins too. A client id is not a secret.
 */
export const AUTH0_DOMAIN = 'findadoc.jp.auth0.com'
export const AUTH0_CLIENT_ID = 'HB5Jow9yA5yiA4LTPQCKBYrfDyRkO9JX'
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

/** Options for `createAuth0`. Auth0 sends the user back to this app's origin. */
export function auth0ClientOptions(origin: string) {
    return {
        domain: AUTH0_DOMAIN,
        clientId: AUTH0_CLIENT_ID,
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
