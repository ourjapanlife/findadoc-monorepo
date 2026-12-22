import { DEFAULT_LOCALE_CODE, LOCALE_CODES } from './localePath'

/**
 * The preview gate for clinic pages and booking. The site's clinic landings and the book app
 * (book.findadoc.jp) read the same mode and the same cookie name. The cookie is per host, so a
 * link from one app to the other carries `?preview=1` while the mode is `preview`.
 *
 * `preview`: `?preview=1` sets the cookie, `?preview=0` clears it, and without it the page is a 404.
 * `public`: no cookie needed. `off`: always a 404.
 */
export const CLINIC_LANDING_PREVIEW_COOKIE = 'online_clinic_preview'

export const CLINIC_LANDING_PREVIEW_MAX_AGE = 60 * 60 * 24 * 30

/** Site locales that carry a URL prefix. English is the unprefixed root. */
export const CLINIC_LANDING_LOCALE_PREFIXES: readonly string[] = LOCALE_CODES.filter(
    code => code !== DEFAULT_LOCALE_CODE
)

export type ClinicLandingMode = 'off' | 'preview' | 'public'

/** Cookie gate for every deploy. Change this to `public` when search should index the clinic. */
export const CLINIC_LANDING_MODE: ClinicLandingMode = 'preview'

export function clinicLandingMode(value: string | null | undefined): ClinicLandingMode {
    if (value === 'public' || value === 'preview') {
        return value
    }
    return 'off'
}

export function clinicLandingsArePublic(value?: string | null): boolean {
    return clinicLandingMode(value ?? CLINIC_LANDING_MODE) === 'public'
}

/** `''` for English, `/{code}` for every other site locale. */
export function clinicLocalePrefix(localeCode: string | null | undefined): string {
    const code = localeCode ?? DEFAULT_LOCALE_CODE
    return CLINIC_LANDING_LOCALE_PREFIXES.includes(code) ? `/${code}` : ''
}

export type ClinicLandingAccess = 'allow' | 'deny' | 'grant' | 'revoke'

export type ClinicLandingPreviewFlag = '0' | '1'

/**
 * `?preview=1` from the route or the address bar. Payload JSON can turn that
 * into a number, and a leftover cookie codec can wrap it in quotes.
 */
export function clinicLandingPreviewFlag(
    queryValue: unknown,
    search?: string | null
): ClinicLandingPreviewFlag | undefined {
    const fromQuery = asPreviewFlag(Array.isArray(queryValue) ? queryValue[0] : queryValue)
    if (fromQuery !== undefined) {
        return fromQuery
    }
    if (search === undefined || search === null || search === '') {
        return undefined
    }
    const query = search.startsWith('?') ? search.slice(1) : search
    return asPreviewFlag(new URLSearchParams(query).get('preview'))
}

function asPreviewFlag(value: unknown): ClinicLandingPreviewFlag | undefined {
    if (value === '1' || value === 1 || value === true) {
        return '1'
    }
    if (value === '0' || value === 0 || value === false) {
        return '0'
    }
    if (typeof value !== 'string') {
        return undefined
    }
    const trimmed = value.trim().replace(/^"+|"+$/g, '')
    if (trimmed === '1') {
        return '1'
    }
    if (trimmed === '0') {
        return '0'
    }
    return undefined
}

/**
 * Preview needs the cookie. `?preview=1` sets it, `?preview=0` clears it.
 * Public does not look at the cookie. Off is a 404.
 */
export function clinicLandingAccess(
    mode: ClinicLandingMode,
    previewQuery: unknown,
    cookieValue: unknown
): ClinicLandingAccess {
    if (mode === 'off') {
        return 'deny'
    }
    if (mode === 'public') {
        return 'allow'
    }
    const preview = clinicLandingPreviewFlag(previewQuery)
    if (preview === '0') {
        return 'revoke'
    }
    if (preview === '1') {
        return 'grant'
    }
    if (asPreviewFlag(cookieValue) === '1') {
        return 'allow'
    }
    return 'deny'
}

