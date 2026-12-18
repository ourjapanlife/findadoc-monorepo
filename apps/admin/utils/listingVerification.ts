import {
    ListingClaimDocumentKind,
    ListingClaimStatus,
    Locale,
    type Facility,
    type ListingChangeRequest,
    type ListingClaim,
    type LocalizedNameInput,
    type PhysicalAddressInput
} from '@findadoc/graphql'
import { addressLines } from '~/utils/facilityCorrectionReview'

/**
 * Pure rules for the verification queues: listing claims, owner and doctor change requests, and
 * doctor licenses (apps/server/docs/listing-claims.md). The API checks every rule again.
 */

/** The API's limit on a decision note (DECISION_NOTE_MAX in apps/server/src/listing/claimRules.ts). */
export const DECISION_NOTE_MAX = 1000

/** The MHLW 医師等資格確認検索, where a moderator checks a doctor's name, number, and year. */
export const MHLW_LICENSE_SEARCH_URL = 'https://licenseif.mhlw.go.jp/search_isei/'

/** The claim statuses a moderator can list. A withdrawn claim needs no one. */
export const CLAIM_STATUS_FILTERS = [
    ListingClaimStatus.Pending,
    ListingClaimStatus.Draft,
    ListingClaimStatus.Approved,
    ListingClaimStatus.Rejected
] as const

export type ClaimStatusFilter = typeof CLAIM_STATUS_FILTERS[number]

export const DEFAULT_CLAIM_STATUS: ClaimStatusFilter = ListingClaimStatus.Pending

export function isClaimStatusFilter(value: unknown): value is ClaimStatusFilter {
    return CLAIM_STATUS_FILTERS.some(status => status === value)
}

/** The message key for the contact check: passed by email, passed by phone, or not yet. */
export function claimContactKey(claim: Pick<ListingClaim, 'contactVerified' | 'emailDomainMatched'>): string {
    if (!claim.contactVerified) {
        return 'verification.claim.contactNotVerified'
    }
    return claim.emailDomainMatched ? 'verification.claim.contactVerifiedByEmail' : 'verification.claim.contactVerified'
}

/** True when a moderator may still call: the claim is open and its contact is not checked yet. */
export function claimNeedsCall(
    claim: Pick<ListingClaim, 'status' | 'contactVerified' | 'emailDomainMatched'>
): boolean {
    const open = claim.status === ListingClaimStatus.Draft || claim.status === ListingClaimStatus.Pending
    return open && !claim.contactVerified && !claim.emailDomainMatched
}

/**
 * Why a claim cannot be approved yet, as a message key, or null. Only a pending claim with a
 * checked contact and a document can be; the API refuses the rest.
 */
export function claimApproveBlockKey(
    claim: Pick<ListingClaim, 'status' | 'contactVerified' | 'hasDocument'>
): string | null {
    if (claim.status !== ListingClaimStatus.Pending) {
        return 'verification.claim.notPending'
    }
    if (!claim.contactVerified) {
        return 'verification.claim.contactFirst'
    }
    return claim.hasDocument ? null : 'verification.claim.documentFirst'
}

export type DecisionNoteProblem = 'required' | 'tooLong'

/**
 * Why a decision cannot be sent yet, or null. A rejection needs a note, because the claimant,
 * owner, or doctor reads it. An approval may carry one.
 */
export function decisionNoteProblem(approve: boolean, note: string): DecisionNoteProblem | null {
    const trimmed = note.trim()
    if (trimmed.length > DECISION_NOTE_MAX) {
        return 'tooLong'
    }
    return !approve && trimmed === '' ? 'required' : null
}

/** The note to send: trimmed, or null when empty. */
export function decisionNoteInput(note: string): string | null {
    const trimmed = note.trim()
    return trimmed === '' ? null : trimmed
}

/** The value as an https link, or null. A stored link is shown as a link only when it is https. */
export function httpsHref(value: string | null | undefined): string | null {
    const trimmed = value?.trim() ?? ''
    if (trimmed === '') {
        return null
    }
    try {
        return new URL(trimmed).protocol === 'https:' ? trimmed : null
    } catch {
        return null
    }
}

/**
 * The claim document link from our API, or null. It is https in production and http on the local
 * API; anything else, such as a `javascript:` URL, is never opened.
 */
export function documentHref(value: string | null | undefined): string | null {
    const trimmed = value?.trim() ?? ''
    try {
        const protocol = new URL(trimmed).protocol
        return protocol === 'https:' || protocol === 'http:' ? trimmed : null
    } catch {
        return null
    }
}

/** The host of the clinic's website, to compare with the claimant's email. */
export function websiteHost(value: string | null | undefined): string {
    const href = httpsHref(value)
    return href === null ? '' : new URL(href).hostname.replace(/^www\./, '')
}

// Literal keys, so the unused-key check sees each one.
const DOCUMENT_KIND_KEYS: Readonly<Record<ListingClaimDocumentKind, string>> = {
    [ListingClaimDocumentKind.InsuranceDesignation]: 'verification.documentKinds.insuranceDesignation',
    [ListingClaimDocumentKind.OpeningNotice]: 'verification.documentKinds.openingNotice',
    [ListingClaimDocumentKind.RegistryCertificate]: 'verification.documentKinds.registryCertificate'
}

export function documentKindKey(kind: ListingClaimDocumentKind | null | undefined): string {
    return kind === null || kind === undefined ? 'verification.documentKinds.none' : DOCUMENT_KIND_KEYS[kind]
}

const CLAIM_STATUS_KEYS: Readonly<Record<ListingClaimStatus, string>> = {
    [ListingClaimStatus.Draft]: 'verification.claimStatus.draft',
    [ListingClaimStatus.Pending]: 'verification.claimStatus.pending',
    [ListingClaimStatus.Approved]: 'verification.claimStatus.approved',
    [ListingClaimStatus.Rejected]: 'verification.claimStatus.rejected',
    [ListingClaimStatus.Withdrawn]: 'verification.claimStatus.withdrawn'
}

export function claimStatusKey(status: ListingClaimStatus): string {
    return CLAIM_STATUS_KEYS[status]
}

const ERROR_KEYS: Readonly<Record<string, string>> = {
    DECISION_NOTE_REQUIRED: 'verification.errors.noteRequired',
    LISTING_CLAIM_STATUS_CHANGED: 'verification.errors.statusChanged',
    LISTING_CLAIM_INCOMPLETE: 'verification.errors.claimIncomplete',
    SUBMISSION_STATUS_CHANGED: 'verification.errors.statusChanged',
    NOT_FOUND: 'verification.errors.notFound',
    CORRECTION_CITY_REQUIRED: 'verification.errors.cityRequired',
    CHANGE_REQUEST_EMPTY: 'verification.errors.changeEmpty',
    UNAUTHORIZED: 'verification.errors.notAllowed',
    FORBIDDEN: 'verification.errors.notAllowed'
}

/** The message key for an API refusal. A code this screen does not know gets the general one. */
export function verificationErrorKey(code: string | undefined): string {
    return code !== undefined && Object.hasOwn(ERROR_KEYS, code)
        ? ERROR_KEYS[code] ?? 'verification.errors.generic'
        : 'verification.errors.generic'
}

/** One name on one line: romaji "Given Middle Family", Japanese "Family Given". */
export function nameLine(name: Pick<LocalizedNameInput, 'firstName' | 'lastName' | 'middleName' | 'locale'>): string {
    const parts = name.locale === Locale.JaJp
        ? [name.lastName, name.firstName]
        : [name.firstName, name.middleName, name.lastName]
    return parts.map(part => part?.trim() ?? '').filter(part => part !== '').join(' ')
}

/** The romaji line, then the Japanese line. A locale without a name is left out. */
export function nameLines(names: readonly LocalizedNameInput[]): string[] {
    return [Locale.EnUs, Locale.JaJp]
        .map(locale => names.find(name => name.locale === locale))
        .filter((name): name is LocalizedNameInput => name !== undefined)
        .map(nameLine)
        .filter(line => line !== '')
}

export type FacilityChangeSet = {
    nameEn?: string
    nameJa?: string
    address?: PhysicalAddressInput
    googleMapsUrl?: string
    note?: string
}

export type ProfessionalChangeSet = {
    names: LocalizedNameInput[]
    note?: string
}

export type ParsedChangeRequest
    = | { kind: 'facility', facilityId: string, changes: FacilityChangeSet }
      | { kind: 'professional', professionalId: string, changes: ProfessionalChangeSet }
      | { kind: 'unreadable' }

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function optionalText(record: Record<string, unknown>, key: string): string | undefined {
    const value = record[key]
    return typeof value === 'string' ? value : undefined
}

const ADDRESS_FIELDS = [
    'addressLine1En', 'addressLine1Ja', 'addressLine2En', 'addressLine2Ja',
    'cityEn', 'cityJa', 'postalCode', 'prefectureEn', 'prefectureJa'
] as const satisfies readonly (keyof PhysicalAddressInput)[]

function parseAddress(value: unknown): PhysicalAddressInput | undefined {
    if (!isRecord(value)) {
        return undefined
    }
    const entries = ADDRESS_FIELDS.map(field => [field, optionalText(value, field) ?? ''] as const)
    const address = Object.fromEntries(entries) as PhysicalAddressInput
    return address.addressLine1En === '' && address.addressLine1Ja === '' ? undefined : address
}

const NAME_LOCALES: readonly string[] = [Locale.EnUs, Locale.JaJp]

function parseName(value: unknown): LocalizedNameInput | undefined {
    if (!isRecord(value)) {
        return undefined
    }
    const locale = value.locale
    const firstName = optionalText(value, 'firstName')
    const lastName = optionalText(value, 'lastName')
    if (typeof locale !== 'string' || !NAME_LOCALES.includes(locale) || firstName === undefined
      || lastName === undefined) {
        return undefined
    }
    const middleName = optionalText(value, 'middleName')
    return { firstName, lastName, locale: locale as Locale, ...(middleName === undefined ? {} : { middleName }) }
}

function withNote<T extends object>(changes: T, record: Record<string, unknown>): T & { note?: string } {
    const note = optionalText(record, 'note')?.trim()
    return note === undefined || note === '' ? changes : { ...changes, note }
}

function parseFacilityChanges(record: Record<string, unknown>): FacilityChangeSet {
    const nameEn = optionalText(record, 'nameEn')
    const nameJa = optionalText(record, 'nameJa')
    const address = parseAddress(record.address)
    const googleMapsUrl = optionalText(record, 'googleMapsUrl')
    return withNote({
        ...(nameEn === undefined ? {} : { nameEn }),
        ...(nameJa === undefined ? {} : { nameJa }),
        ...(address === undefined ? {} : { address }),
        ...(googleMapsUrl === undefined ? {} : { googleMapsUrl })
    }, record)
}

/**
 * Reads a change request's `changes` JSON. A clinic change names the facility, a doctor change the
 * professional. Anything else, or JSON this screen cannot read, is unreadable and is not approved here.
 */
export function parseChangeRequest(
    request: Pick<ListingChangeRequest, 'facilityId' | 'professionalId' | 'changes'>
): ParsedChangeRequest {
    let parsed: unknown
    try {
        parsed = JSON.parse(request.changes)
    } catch {
        return { kind: 'unreadable' }
    }
    if (!isRecord(parsed)) {
        return { kind: 'unreadable' }
    }
    const facilityId = request.facilityId ?? ''
    const professionalId = request.professionalId ?? ''
    if (facilityId !== '') {
        const changes = parseFacilityChanges(parsed)
        const changesSomething = changes.nameEn !== undefined || changes.nameJa !== undefined
          || changes.address !== undefined || changes.googleMapsUrl !== undefined
        return changesSomething ? { kind: 'facility', facilityId, changes } : { kind: 'unreadable' }
    }
    if (professionalId !== '' && Array.isArray(parsed.names)) {
        const names = parsed.names.map(parseName).filter((name): name is LocalizedNameInput => name !== undefined)
        return names.length > 0
            ? { kind: 'professional', professionalId, changes: withNote({ names }, parsed) }
            : { kind: 'unreadable' }
    }
    return { kind: 'unreadable' }
}

/** True when approving needs the moderator to pick the city: an address change does. */
export function changeNeedsCity(parsed: ParsedChangeRequest): boolean {
    return parsed.kind === 'facility' && parsed.changes.address !== undefined
}

export type VerificationChangeField = 'nameEn' | 'nameJa' | 'address' | 'googleMapsUrl' | 'romajiName' | 'japaneseName'

export type VerificationChangeRow = {
    field: VerificationChangeField
    labelKey: string
    before: string[]
    after: string[]
}

/** The facility fields a change request can touch, as the listing has them now. */
export type ChangeRequestFacility = Pick<Facility, 'nameEn' | 'nameJa'> & { contact?: Facility['contact'] | null }

function textLines(value: string | null | undefined): string[] {
    const trimmed = value?.trim() ?? ''
    return trimmed === '' ? [] : [trimmed]
}

/** One row per requested field: what the listing says now, and what the owner asked for. */
export function facilityChangeRows(
    current: ChangeRequestFacility | null,
    changes: FacilityChangeSet
): VerificationChangeRow[] {
    const rows: VerificationChangeRow[] = []
    if (changes.nameEn !== undefined) {
        rows.push({
            field: 'nameEn',
            labelKey: 'verification.fields.nameEn',
            before: textLines(current?.nameEn),
            after: textLines(changes.nameEn)
        })
    }
    if (changes.nameJa !== undefined) {
        rows.push({
            field: 'nameJa',
            labelKey: 'verification.fields.nameJa',
            before: textLines(current?.nameJa),
            after: textLines(changes.nameJa)
        })
    }
    if (changes.address !== undefined) {
        rows.push({
            field: 'address',
            labelKey: 'verification.fields.address',
            before: addressLines(current?.contact?.address),
            after: addressLines(changes.address)
        })
    }
    if (changes.googleMapsUrl !== undefined) {
        rows.push({
            field: 'googleMapsUrl',
            labelKey: 'verification.fields.googleMapsUrl',
            before: textLines(current?.contact?.googleMapsUrl),
            after: textLines(changes.googleMapsUrl)
        })
    }
    return rows
}

function nameRowLines(names: readonly LocalizedNameInput[] | null, locale: Locale): string[] {
    const name = names?.find(candidate => candidate.locale === locale)
    const line = name === undefined ? '' : nameLine(name)
    return line === '' ? [] : [line]
}

/** The doctor's romaji and Japanese names now, next to the requested ones. */
export function professionalChangeRows(
    current: readonly LocalizedNameInput[] | null,
    changes: ProfessionalChangeSet
): VerificationChangeRow[] {
    return [
        {
            field: 'romajiName' as const,
            labelKey: 'verification.fields.romajiName',
            before: nameRowLines(current, Locale.EnUs),
            after: nameRowLines(changes.names, Locale.EnUs)
        },
        {
            field: 'japaneseName' as const,
            labelKey: 'verification.fields.japaneseName',
            before: nameRowLines(current, Locale.JaJp),
            after: nameRowLines(changes.names, Locale.JaJp)
        }
    ].filter(row => row.after.length > 0)
}
