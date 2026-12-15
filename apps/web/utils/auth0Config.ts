import { localeCodeFromPath, localizedPath, unlocalizedPath } from '@findadoc/web-base/utils/localePath'

/** Auth0 API identifier — must match the findadoc API in Auth0 and the server JWT audience. */
export const AUTH0_API_AUDIENCE = 'findadoc'

export const AUTH0_DOMAIN = 'findadoc.jp.auth0.com'
export const AUTH0_CLIENT_ID = 'HB5Jow9yA5yiA4LTPQCKBYrfDyRkO9JX'

/**
 * Production can restore a reload through the Auth0 iframe. Localhost cannot:
 * that cookie is third-party there, so the browser blocks it. Only a local
 * origin keeps the tokens in localStorage.
 */
export function auth0CacheLocation(origin: string): 'memory' | 'localstorage' {
    try {
        const host = new URL(origin).hostname
        if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') {
            return 'localstorage'
        }
    } catch {
        return 'memory'
    }

    return 'memory'
}

const LOGIN_PATH = '/login'
export const AUTH_RETURN_TO_QUERY = 'returnTo'

/**
 * Site locale to the Universal Login language Auth0 names it by. Auth0 has no Nepali, so
 * ne-NP is left out and Auth0 shows its default. Each language must also be enabled in the
 * tenant settings, or Auth0 ignores it.
 */
const AUTH0_UI_LOCALES: Readonly<Record<string, string>> = {
    'en-US': 'en',
    'ja-JP': 'ja',
    'zh-CN': 'zh-CN',
    'ko-KR': 'ko',
    'vi-VN': 'vi',
    'tl-PH': 'tl',
    'id-ID': 'id',
    'pt-BR': 'pt-BR',
    'fr-FR': 'fr-FR',
    'ru-RU': 'ru',
    'de-DE': 'de',
    'it-IT': 'it'
}

/** The Auth0 `ui_locales` value for a site locale, or undefined when Auth0 has no such language. */
export function auth0UiLocale(localeCode: string): string | undefined {
    return AUTH0_UI_LOCALES[localeCode]
}

/** Authorization params for Auth0. With `localeCode`, the login page opens in that language. */
export function getAuth0AuthorizationParams(redirectUri?: string, localeCode?: string) {
    const uiLocale = localeCode === undefined ? undefined : auth0UiLocale(localeCode)
    return {
        audience: AUTH0_API_AUDIENCE,
        // eslint-disable-next-line camelcase
        redirect_uri: redirectUri ?? (import.meta.client ? window.location.origin : ''),
        // eslint-disable-next-line camelcase
        ...(uiLocale === undefined ? {} : { ui_locales: uiLocale })
    }
}

/** Reject unsafe or recursive post-login targets. */
export function sanitizeAuthReturnPath(path: string | null | undefined): string | null {
    if (!path || !path.startsWith('/') || path.startsWith('//')) {
        return null
    }

    const [pathname = ''] = path.split('?')
    if (isLoginPathname(pathname)) {
        return null
    }

    return path
}

/** The login page in any locale: `/login` and `/ja-JP/login`. */
function isLoginPathname(pathname: string): boolean {
    const bare = unlocalizedPath(pathname)
    return bare === LOGIN_PATH || bare.startsWith(`${LOGIN_PATH}/`)
}

/**
 * Resolve where to send the user after Auth0 login.
 * On the login page in any locale, honors `?returnTo=`, else that locale's home.
 * Elsewhere it uses the current route.
 */
export function resolveAuthReturnPath(currentFullPath: string): string {
    // Vue Router leaves `?` unescaped in a query value, so only the first one starts the query.
    const queryStart = currentFullPath.indexOf('?')
    const pathname = queryStart === -1 ? currentFullPath : currentFullPath.slice(0, queryStart)
    const search = queryStart === -1 ? '' : currentFullPath.slice(queryStart + 1)

    if (isLoginPathname(pathname)) {
        if (search) {
            const returnTo = sanitizeAuthReturnPath(
                new URLSearchParams(search).get(AUTH_RETURN_TO_QUERY)
            )
            if (returnTo) {
                return returnTo
            }
        }

        return localizedPath('/', localeCodeFromPath(pathname))
    }

    return sanitizeAuthReturnPath(currentFullPath) ?? '/'
}

export function getAuth0ClientOptions(redirectUri?: string) {
    const origin = redirectUri ?? (import.meta.client ? window.location.origin : '')

    return {
        domain: AUTH0_DOMAIN,
        clientId: AUTH0_CLIENT_ID,
        cacheLocation: auth0CacheLocation(origin),
        authorizationParams: getAuth0AuthorizationParams(redirectUri)
    }
}

export function buildLoginRoute(returnTo: string) {
    return {
        path: LOGIN_PATH,
        query: {
            [AUTH_RETURN_TO_QUERY]: sanitizeAuthReturnPath(returnTo) ?? '/'
        }
    }
}

export function isAuth0ConsentRequiredError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
        return false
    }

    const auth0Error = error as { error?: string, error_description?: string, message?: string }
    return auth0Error.error === 'consent_required'
      || auth0Error.error_description === 'Consent required'
      || auth0Error.message?.includes('consent_required') === true
      || auth0Error.message?.includes('Consent required') === true
}
