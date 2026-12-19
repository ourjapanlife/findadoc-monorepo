import { createHash, randomBytes } from 'node:crypto'
import { envVariables } from '../../utils/environmentVariables.js'

/**
 * Links that booking emails carry.
 *
 * The patient token sits in the URL fragment, so it never reaches a server or
 * CDN access log. Only its sha256 is stored (booking_submissions.cancel_token_hash).
 */

const PRODUCTION_ADMIN_ORIGIN = 'https://admin.findadoc.jp'
const LOCAL_ADMIN_ORIGIN = 'http://localhost:3001'
// Find a Doc for Clinics (apps/clinics), where clinic staff manage bookings.
const PRODUCTION_CLINICS_ORIGIN = 'https://clinics.findadoc.jp'
const LOCAL_CLINICS_ORIGIN = 'http://localhost:3002'
// Find a Doc Book (apps/book), where patients book and manage a visit.
const PRODUCTION_BOOK_ORIGIN = 'https://book.findadoc.jp'
const LOCAL_BOOK_ORIGIN = 'http://localhost:3003'
const DEFAULT_LOCALE = 'en-US'

/** A configured origin when it is absolute http(s), else production's or the local one. */
function configuredOrigin(configured: string | undefined, production: string, local: string): string {
    const origin = (configured ?? '').trim().replace(/\/+$/, '')
    if (/^https?:\/\//.test(origin)) {
        return origin
    }
    return envVariables.isProduction() ? production : local
}

/** CLINICS_URL when it is an absolute http(s) origin. */
export function clinicsOrigin(): string {
    return configuredOrigin(envVariables.clinicsURL(), PRODUCTION_CLINICS_ORIGIN, LOCAL_CLINICS_ORIGIN)
}

/** BOOK_URL when it is an absolute http(s) origin, else the book app for this environment. */
export function bookOrigin(): string {
    return configuredOrigin(envVariables.bookURL(), PRODUCTION_BOOK_ORIGIN, LOCAL_BOOK_ORIGIN)
}

/** ADMIN_URL when it is an absolute http(s) origin, else the admin app for this environment. */
export function adminOrigin(): string {
    return configuredOrigin(envVariables.adminURL(), PRODUCTION_ADMIN_ORIGIN, LOCAL_ADMIN_ORIGIN)
}

function localePrefix(locale: string): string {
    return locale === DEFAULT_LOCALE ? '' : `/${locale}`
}

export function newPatientToken(): { token: string, hash: string } {
    const token = randomBytes(32).toString('base64url')
    return { token, hash: hashPatientToken(token) }
}

export function hashPatientToken(token: string): string {
    return createHash('sha256').update(token.trim()).digest('hex')
}

/** The patient's manage link in the book app, in the language they booked in. */
export function patientBookingUrl(token: string, locale: string): string {
    return `${bookOrigin()}${localePrefix(locale)}/manage#${token}`
}

/** The clinic's page in Find a Doc for Clinics. Its paths carry no locale. */
export function clinicDashboardUrl(facilityId: string): string {
    return `${clinicsOrigin()}/${encodeURIComponent(facilityId)}`
}
