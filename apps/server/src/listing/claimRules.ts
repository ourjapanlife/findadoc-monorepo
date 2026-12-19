import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { FacilityVerificationStatus, ListingClaimDocumentKind, ListingClaimStatus } from '@findadoc/graphql'

/** Pure rules for listing claims (docs/listing-claims.md), apart from the database. */

export const CLAIM_STATUS = {
    DRAFT: 'draft',
    PENDING: 'pending',
    APPROVED: 'approved',
    REJECTED: 'rejected',
    WITHDRAWN: 'withdrawn'
} as const

export type ClaimStatus = typeof CLAIM_STATUS[keyof typeof CLAIM_STATUS]

export const OPEN_CLAIM_STATUSES: readonly ClaimStatus[] = [CLAIM_STATUS.DRAFT, CLAIM_STATUS.PENDING]

export const CLAIMANT_TEXT_MAX = 100
export const DECISION_NOTE_MAX = 1000
export const CONTACT_CODE_MAX_ATTEMPTS = 5
/** Contact code emails per claim. After that, a moderator calls. */
export const CONTACT_CODE_EMAIL_MAX = 5
/** Minimum time between two contact code emails for one claim. */
export const CONTACT_CODE_EMAIL_INTERVAL_MS = 10 * 60 * 1000

const CLAIM_STATUS_TO_GQL: Record<ClaimStatus, ListingClaimStatus> = {
    draft: ListingClaimStatus.Draft,
    pending: ListingClaimStatus.Pending,
    approved: ListingClaimStatus.Approved,
    rejected: ListingClaimStatus.Rejected,
    withdrawn: ListingClaimStatus.Withdrawn
}

export function isClaimStatus(value: string): value is ClaimStatus {
    return Object.hasOwn(CLAIM_STATUS_TO_GQL, value)
}

export function claimStatusToGql(status: string): ListingClaimStatus {
    return isClaimStatus(status) ? CLAIM_STATUS_TO_GQL[status] : ListingClaimStatus.Withdrawn
}

export function claimStatusFromGql(status: ListingClaimStatus): ClaimStatus {
    const found = (Object.entries(CLAIM_STATUS_TO_GQL) as [ClaimStatus, ListingClaimStatus][])
        .find(([, gql]) => gql === status)
    return found?.[0] ?? CLAIM_STATUS.WITHDRAWN
}

const DOCUMENT_KIND_TO_GQL: Record<string, ListingClaimDocumentKind> = {
    insurance_designation: ListingClaimDocumentKind.InsuranceDesignation,
    opening_notice: ListingClaimDocumentKind.OpeningNotice,
    registry_certificate: ListingClaimDocumentKind.RegistryCertificate
}

export function documentKindToGql(kind: string | null): ListingClaimDocumentKind | null {
    return kind === null ? null : DOCUMENT_KIND_TO_GQL[kind] ?? null
}

export function documentKindFromGql(kind: ListingClaimDocumentKind): string {
    return kind.toLowerCase()
}

/**
 * Mail hosts anyone can sign up to. An address there says nothing about the clinic, even when
 * the clinic's website is on the same host.
 */
const SHARED_MAIL_DOMAINS: ReadonlySet<string> = new Set([
    'gmail.com', 'googlemail.com', 'yahoo.co.jp', 'yahoo.com', 'ymail.com', 'icloud.com', 'me.com', 'mac.com',
    'outlook.com', 'outlook.jp', 'hotmail.com', 'hotmail.co.jp', 'live.jp', 'live.com', 'msn.com', 'aol.com',
    'docomo.ne.jp', 'ezweb.ne.jp', 'au.com', 'softbank.ne.jp', 'i.softbank.jp', 'ymobile.ne.jp', 'rakuten.jp',
    'nifty.com', 'biglobe.ne.jp', 'ocn.ne.jp', 'so-net.ne.jp', 'proton.me', 'protonmail.com', 'gmx.com'
])

function hostOf(website: string | null | undefined): string | null {
    if (typeof website !== 'string' || website.trim() === '') {
        return null
    }
    try {
        const url = new URL(website.trim())
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.hostname.toLowerCase() : null
    } catch {
        return null
    }
}

/**
 * True when the email's domain is the clinic website's host or a parent of it: info@clinic.jp
 * matches https://www.clinic.jp. A shared mail host never matches.
 */
export function emailMatchesWebsite(email: string, website: string | null | undefined): boolean {
    const at = email.lastIndexOf('@')
    const domain = at === -1 ? '' : email.slice(at + 1).toLowerCase()
    const host = hostOf(website)
    if (domain === '' || host === null || SHARED_MAIL_DOMAINS.has(domain) || !domain.includes('.')) {
        return false
    }
    return host === domain || host.endsWith(`.${domain}`)
}

/**
 * A facility a visitor can see: not archived or hidden, and with a city, or an online clinic a
 * moderator confirmed. Only those are claimed. A test clinic is always hidden, and is claimed
 * all the same, so the claim flow can be tried on production.
 */
export function isClaimableFacility(facility: {
    city_id: string | null
    online: boolean | null
    verification_status: string
    archived_at: string | null
    hidden_at: string | null
    is_test?: boolean
}): boolean {
    if (facility.archived_at !== null || (facility.hidden_at !== null && facility.is_test !== true)) {
        return false
    }
    if (facility.online === true) {
        return facility.verification_status === FacilityVerificationStatus.Confirmed
    }
    return facility.city_id !== null
        && facility.verification_status !== FacilityVerificationStatus.UnverifiedLocation
}

/** True when the last contact code email is too recent for another one. */
export function contactEmailTooSoon(emailedAt: string | Date | null, now = Date.now()): boolean {
    if (emailedAt === null) {
        return false
    }
    const sentAt = new Date(emailedAt).getTime()
    return Number.isFinite(sentAt) && now - sentAt < CONTACT_CODE_EMAIL_INTERVAL_MS
}

/** A fresh 6-digit code, zero-padded. */
export function newContactCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0')
}

/** The stored form of a code. The claim id salts it, so one hash says nothing about another claim. */
export function hashContactCode(claimId: string, code: string): string {
    return createHash('sha256').update(`${claimId}:${code}`).digest('hex')
}

/** Compares a typed code with the stored hash in constant time. Spaces and hyphens are ignored. */
export function contactCodeMatches(claimId: string, typed: string, storedHash: string): boolean {
    const code = typed.replace(/[\s-]/g, '')
    if (!/^[0-9]{6}$/.test(code)) {
        return false
    }
    const expected = Buffer.from(storedHash, 'hex')
    const actual = Buffer.from(hashContactCode(claimId, code), 'hex')
    return expected.length === actual.length && timingSafeEqual(expected, actual)
}

/** Trimmed text between 1 and max characters, or null. */
export function boundedText(value: string | null | undefined, max: number): string | null {
    if (typeof value !== 'string') {
        return null
    }
    const trimmed = value.trim()
    return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null
}
