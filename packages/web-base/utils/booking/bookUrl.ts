import { clinicLocalePrefix } from '../clinicPreview'
import { BOOK_LOCAL_ORIGIN, BOOK_ORIGIN, SITE_LOCAL_ORIGIN, SITE_ORIGIN } from '../site'
import { bookingQueryString, type BookingQuery } from './query'

/** `host:port` from a request. The port stays attached to the colon. */
export function splitRequestHost(requestHost: string | null | undefined): { hostname: string, port: string } {
    const raw = (requestHost ?? '').trim().toLowerCase()
    const colon = raw.lastIndexOf(':')
    if (colon < 0) {
        return { hostname: raw, port: '' }
    }
    return { hostname: raw.slice(0, colon), port: raw.slice(colon) }
}

/** `localhost`, `{slug}.localhost`, or `127.0.0.1`, with or without a port. */
export function isLocalRequestHost(requestHost: string | null | undefined): boolean {
    const { hostname } = splitRequestHost(requestHost)
    return hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1'
}

/** The book app's origin. A local page links to the local book app. */
export function bookOrigin(requestHost?: string | null): string {
    return isLocalRequestHost(requestHost) ? BOOK_LOCAL_ORIGIN : BOOK_ORIGIN
}

/** The site's origin. A local page links to the local site. */
export function siteOrigin(requestHost?: string | null): string {
    return isLocalRequestHost(requestHost) ? SITE_LOCAL_ORIGIN : SITE_ORIGIN
}

export type BookPageOptions = {
    localeCode?: string | null
    query?: BookingQuery
    /** `'1'` while the preview gate is on: the book app's cookie is its own, so the link carries it. */
    preview?: '0' | '1'
}

/** A clinic's Book page path inside the book app: `/{clinicId}`, under the locale prefix. */
export function bookPagePath(clinicId: string, options: BookPageOptions = {}): string {
    const prefix = clinicLocalePrefix(options.localeCode)
    const search = bookingQueryString(options.query ?? {}, options.preview)
    return `${prefix}/${encodeURIComponent(clinicId)}${search}`
}

/** A clinic's Book page as an absolute URL in the book app, for links from another app or a clinic host. */
export function bookPageUrl(
    clinicId: string,
    options: BookPageOptions & { requestHost?: string | null } = {}
): string {
    return `${bookOrigin(options.requestHost)}${bookPagePath(clinicId, options)}`
}
