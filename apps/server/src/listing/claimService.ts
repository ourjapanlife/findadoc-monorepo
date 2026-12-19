import type {
    CreateListingClaimDocumentUploadUrlInput,
    DecideListingClaimInput,
    ListingClaim,
    ListingClaimDocumentUploadUrl,
    ListingClaimReview,
    ListingClaimStatus,
    SetListingClaimDocumentInput,
    UpdateListingClaimInput
} from '@findadoc/graphql'
import { sql, type Selectable, type Transaction } from 'kysely'
import { MEMBERSHIP_ROLE } from '../booking/access.js'
import { sendTransactionalEmail, type OutboundEmail } from '../email/sesClient.js'
import { db } from '../kyselyClient.js'
import { errorLogFields, logger } from '../logger.js'
import { ErrorCode, type Result } from '../result.js'
import { storedContactInput } from '../services/facilityService.js'
import {
    CLAIM_DOCUMENT_MAX_BYTES,
    claimDocumentByteSize,
    claimDocumentDownloadUrl,
    createClaimDocumentUploadTarget,
    isClaimDocumentContentType,
    isClaimDocumentKeyFor
} from '../storage/claimDocumentStorage.js'
import { deleteBookingObject, localBookingContentType } from '../storage/objectStorage.js'
import type { Database, ListingClaimsTable } from '../typeDefs/kyselyTypes.js'
import { isValidEmail } from '../../utils/stringUtils.js'
import { UUID_REGEX } from '../validation/validateFacility.js'
import { isListingMember, type ListingAccess } from './access.js'
import { claimContactCodeEmail } from './claimEmail.js'
import {
    CLAIM_STATUS,
    CLAIMANT_TEXT_MAX,
    CONTACT_CODE_EMAIL_MAX,
    CONTACT_CODE_MAX_ATTEMPTS,
    DECISION_NOTE_MAX,
    OPEN_CLAIM_STATUSES,
    boundedText,
    claimStatusFromGql,
    claimStatusToGql,
    contactCodeMatches,
    contactEmailTooSoon,
    documentKindFromGql,
    documentKindToGql,
    emailMatchesWebsite,
    hashContactCode,
    isClaimableFacility,
    newContactCode
} from './claimRules.js'

/**
 * Listing claims: a signed-in person proves they represent a clinic, and a moderator approves
 * it (docs/listing-claims.md). Approval makes them the clinic's owner for its listing. It never
 * opens booking: that needs a booking plan.
 */

const LIST_LIMIT = 200

type ClaimRow = Selectable<ListingClaimsTable> & {
    name_en: string
    name_ja: string
    contact: unknown
}

function refused<T>(field: string, errorCode: ErrorCode, httpStatus: number): Result<T> {
    return { data: undefined as never, hasErrors: true, errors: [{ field, errorCode, httpStatus }] }
}

function ok<T>(data: T): Result<T> {
    return { data, hasErrors: false }
}

function claimQuery(executor: Pick<typeof db, 'selectFrom'> = db) {
    return executor.selectFrom('listing_claims as claim')
        .innerJoin('facilities as facility', 'facility.id', 'claim.facility_id')
        .selectAll('claim')
        .select(['facility.name_en', 'facility.name_ja', 'facility.contact'])
}

function claimFromRow(row: ClaimRow): ListingClaim {
    const contact = storedContactInput(row.contact)
    return {
        id: row.id,
        facilityId: row.facility_id,
        facilityNameEn: row.name_en,
        facilityNameJa: row.name_ja,
        facilityPhone: contact?.phone ?? null,
        facilityEmail: listingEmail(row.contact),
        status: claimStatusToGql(row.status),
        claimantName: row.claimant_name,
        claimantTitle: row.claimant_title,
        attested: row.attested_at !== null,
        emailDomainMatched: row.email_domain_matched,
        contactVerified: isContactVerified(row),
        contactCodeAttemptsLeft: Math.max(0, CONTACT_CODE_MAX_ATTEMPTS - row.contact_code_attempts),
        contactCodeEmailedAt: row.contact_code_emailed_at === null
            ? null
            : new Date(row.contact_code_emailed_at).toISOString(),
        contactCodeEmailsLeft: Math.max(0, CONTACT_CODE_EMAIL_MAX - row.contact_code_emails),
        documentKind: documentKindToGql(row.document_kind),
        hasDocument: row.document_object_key !== null,
        submittedAt: row.submitted_at,
        decidedAt: row.decided_at,
        decisionNote: row.status === CLAIM_STATUS.REJECTED ? row.decision_note : null,
        createdDate: row.created_date
    }
}

/** The email on the listing, when it is a usable address. The contact code email goes only there. */
function listingEmail(contact: unknown): string | null {
    const email = storedContactInput(contact)?.email?.trim() ?? ''
    return email !== '' && isValidEmail(email) ? email : null
}

function reviewFromRow(row: ClaimRow): ListingClaimReview {
    return {
        claim: { ...claimFromRow(row), decisionNote: row.decision_note },
        email: row.email,
        facilityWebsite: storedContactInput(row.contact)?.website ?? null,
        callCodeActive: row.contact_code_hash !== null
    }
}

/** The signed-in user's own claim, or undefined. Another person's claim reads as missing. */
async function ownClaim(claimId: string, access: ListingAccess): Promise<ClaimRow | undefined> {
    if (access.sub === null || !UUID_REGEX.test(claimId)) {
        return undefined
    }
    return claimQuery().where('claim.id', '=', claimId).where('claim.auth0_sub', '=', access.sub).executeTakeFirst()
}

async function ownDraft(claimId: string, access: ListingAccess): Promise<Result<ClaimRow>> {
    const claim = await ownClaim(claimId, access)
    if (claim === undefined) {
        return refused('claimId', ErrorCode.NOT_FOUND, 404)
    }
    if (claim.status !== CLAIM_STATUS.DRAFT) {
        return refused('claimId', ErrorCode.LISTING_CLAIM_NOT_DRAFT, 409)
    }
    return ok(claim)
}

/** The user's own claim while it is open: a draft, or sent and waiting for a moderator. */
async function ownOpenClaim(claimId: string, access: ListingAccess): Promise<Result<ClaimRow>> {
    const claim = await ownClaim(claimId, access)
    if (claim === undefined) {
        return refused('claimId', ErrorCode.NOT_FOUND, 404)
    }
    if (claim.status !== CLAIM_STATUS.DRAFT && claim.status !== CLAIM_STATUS.PENDING) {
        return refused('claimId', ErrorCode.LISTING_CLAIM_STATUS_CHANGED, 409)
    }
    return ok(claim)
}

async function reload(claimId: string): Promise<ListingClaim> {
    const row = await claimQuery().where('claim.id', '=', claimId).executeTakeFirstOrThrow()
    return claimFromRow(row)
}

export async function listMyListingClaims(access: ListingAccess): Promise<ListingClaim[]> {
    if (access.sub === null) {
        return []
    }
    const rows = await claimQuery()
        .where('claim.auth0_sub', '=', access.sub)
        .orderBy('claim.created_date', 'desc')
        .limit(LIST_LIMIT)
        .execute()
    return rows.map(claimFromRow)
}

/**
 * Starts a claim, or returns the user's open one. Needs a verified email: it is how the
 * moderator and the clinic know who asked, and it may match the clinic's website.
 */
export async function startListingClaim(facilityId: string, access: ListingAccess): Promise<Result<ListingClaim>> {
    if (access.sub === null || access.email === null) {
        return refused('email', ErrorCode.FORBIDDEN, 403)
    }
    if (!UUID_REGEX.test(facilityId)) {
        return refused('facilityId', ErrorCode.INVALID_INPUT, 400)
    }
    if (isListingMember(access, facilityId)) {
        return refused('facilityId', ErrorCode.LISTING_ALREADY_MANAGED, 409)
    }
    const facility = await db.selectFrom('facilities')
        .select(['id', 'city_id', 'online', 'verification_status', 'archived_at', 'hidden_at', 'is_test', 'contact'])
        .where('id', '=', facilityId)
        .executeTakeFirst()
    if (facility === undefined || !isClaimableFacility(facility)) {
        return refused('facilityId', ErrorCode.LISTING_NOT_CLAIMABLE, 400)
    }

    const existing = await claimQuery()
        .where('claim.facility_id', '=', facilityId)
        .where('claim.auth0_sub', '=', access.sub)
        .where('claim.status', 'in', OPEN_CLAIM_STATUSES)
        .executeTakeFirst()
    if (existing !== undefined) {
        return ok(claimFromRow(existing))
    }

    const inserted = await db.insertInto('listing_claims')
        .values({
            facility_id: facilityId,
            auth0_sub: access.sub,
            email: access.email,
            email_domain_matched: emailMatchesWebsite(access.email, storedContactInput(facility.contact)?.website)
        })
        .onConflict(conflict => conflict.columns(['facility_id', 'auth0_sub'])
            .where('status', 'in', OPEN_CLAIM_STATUSES)
            .doNothing())
        .returning('id')
        .executeTakeFirst()
    if (inserted === undefined) {
        // Another request started it at the same time.
        const raced = await claimQuery()
            .where('claim.facility_id', '=', facilityId)
            .where('claim.auth0_sub', '=', access.sub)
            .where('claim.status', 'in', OPEN_CLAIM_STATUSES)
            .executeTakeFirstOrThrow()
        return ok(claimFromRow(raced))
    }
    logger.info(`DB-CREATE: listing claim ${inserted.id} for facility ${facilityId}`)
    return ok(await reload(inserted.id))
}

export async function updateListingClaim(
    input: UpdateListingClaimInput,
    access: ListingAccess
): Promise<Result<ListingClaim>> {
    const draft = await ownDraft(input.claimId, access)
    if (draft.hasErrors) {
        return draft as Result<never>
    }
    const name = boundedText(input.claimantName, CLAIMANT_TEXT_MAX)
    if (name === null) {
        return refused('claimantName', ErrorCode.INVALID_INPUT, 400)
    }
    const title = boundedText(input.claimantTitle, CLAIMANT_TEXT_MAX)
    if (title === null) {
        return refused('claimantTitle', ErrorCode.INVALID_INPUT, 400)
    }
    if (input.attest !== true) {
        return refused('attest', ErrorCode.REQUIRED, 400)
    }
    await db.updateTable('listing_claims')
        .set({ claimant_name: name, claimant_title: title, attested_at: sql`now()`, updated_date: sql`now()` })
        .where('id', '=', draft.data.id)
        .where('status', '=', CLAIM_STATUS.DRAFT)
        .execute()
    return ok(await reload(draft.data.id))
}

export async function createListingClaimDocumentUploadUrl(
    input: CreateListingClaimDocumentUploadUrlInput,
    access: ListingAccess,
    apiBaseUrl: string
): Promise<Result<ListingClaimDocumentUploadUrl>> {
    const draft = await ownDraft(input.claimId, access)
    if (draft.hasErrors) {
        return draft as Result<never>
    }
    if (!isClaimDocumentContentType(input.contentType)) {
        return refused('contentType', ErrorCode.CLAIM_DOCUMENT_INVALID, 400)
    }
    if (!Number.isInteger(input.byteSize) || input.byteSize < 1 || input.byteSize > CLAIM_DOCUMENT_MAX_BYTES) {
        return refused('byteSize', ErrorCode.CLAIM_DOCUMENT_INVALID, 400)
    }
    const target = await createClaimDocumentUploadTarget({
        claimId: draft.data.id,
        contentType: input.contentType,
        byteSize: input.byteSize,
        apiBaseUrl
    })
    return ok(target)
}

export async function setListingClaimDocument(
    input: SetListingClaimDocumentInput,
    access: ListingAccess
): Promise<Result<ListingClaim>> {
    const draft = await ownDraft(input.claimId, access)
    if (draft.hasErrors) {
        return draft as Result<never>
    }
    if (!isClaimDocumentKeyFor(draft.data.id, input.objectKey)) {
        return refused('objectKey', ErrorCode.CLAIM_DOCUMENT_INVALID, 400)
    }
    const byteSize = await claimDocumentByteSize(input.objectKey)
    if (byteSize === null || byteSize < 1 || byteSize > CLAIM_DOCUMENT_MAX_BYTES) {
        return refused('objectKey', ErrorCode.CLAIM_DOCUMENT_INVALID, 400)
    }
    const previousKey = draft.data.document_object_key
    await db.updateTable('listing_claims')
        .set({
            document_kind: documentKindFromGql(input.kind),
            document_object_key: input.objectKey,
            document_content_type: localBookingContentType(input.objectKey),
            updated_date: sql`now()`
        })
        .where('id', '=', draft.data.id)
        .where('status', '=', CLAIM_STATUS.DRAFT)
        .execute()
    if (previousKey !== null && previousKey !== input.objectKey) {
        await deleteClaimDocument(previousKey)
    }
    return ok(await reload(draft.data.id))
}

/** Deletes a claim document. A failure is logged without the key and left for the purge. */
export async function deleteClaimDocument(objectKey: string): Promise<boolean> {
    try {
        await deleteBookingObject(objectKey)
        return true
    } catch (error) {
        logger.warn('Claim document delete failed', { errorName: errorLogFields(error).errorName })
        return false
    }
}

export async function confirmListingClaimContactCode(
    claimId: string,
    code: string,
    access: ListingAccess
): Promise<Result<ListingClaim>> {
    // The contact check may finish after the claim is sent.
    const open = await ownOpenClaim(claimId, access)
    if (open.hasErrors) {
        return open as Result<never>
    }
    const claim = open.data
    if (isContactVerified(claim)) {
        return ok(claimFromRow(claim))
    }
    if (claim.contact_code_hash === null || claim.contact_code_attempts >= CONTACT_CODE_MAX_ATTEMPTS) {
        return refused('code', ErrorCode.CONTACT_CODE_LOCKED, 409)
    }
    if (!contactCodeMatches(claim.id, code, claim.contact_code_hash)) {
        // Compare-and-set on the attempt count, so two quick guesses cannot both use one try.
        await db.updateTable('listing_claims')
            .set({ contact_code_attempts: claim.contact_code_attempts + 1, updated_date: sql`now()` })
            .where('id', '=', claim.id)
            .where('contact_code_attempts', '=', claim.contact_code_attempts)
            .execute()
        return refused('code', ErrorCode.CONTACT_CODE_WRONG, 400)
    }
    await db.updateTable('listing_claims')
        .set({ contact_verified_at: sql`now()`, contact_code_hash: null, updated_date: sql`now()` })
        .where('id', '=', claim.id)
        .where('contact_code_hash', '=', claim.contact_code_hash)
        .execute()
    return ok(await reload(claim.id))
}

/**
 * Emails a new contact code to the email on the listing, so the check needs no phone call. Only
 * the claimant asks for it, at most CONTACT_CODE_EMAIL_MAX times and once every 10 minutes. The
 * email names the claimant, so whoever reads the clinic's mail knows who asked. Tests pass `send`.
 */
export async function emailListingClaimContactCode(
    claimId: string,
    access: ListingAccess,
    send: (message: OutboundEmail) => Promise<unknown> = sendTransactionalEmail
): Promise<Result<ListingClaim>> {
    const open = await ownOpenClaim(claimId, access)
    if (open.hasErrors) {
        return open as Result<never>
    }
    const claim = open.data
    if (isContactVerified(claim)) {
        return ok(claimFromRow(claim))
    }
    const to = listingEmail(claim.contact)
    if (to === null || claim.claimant_name === null || claim.claimant_title === null) {
        return refused('claimId', ErrorCode.CONTACT_EMAIL_UNAVAILABLE, 400)
    }
    if (claim.contact_code_emails >= CONTACT_CODE_EMAIL_MAX) {
        return refused('claimId', ErrorCode.CONTACT_EMAIL_LIMIT, 429)
    }
    if (contactEmailTooSoon(claim.contact_code_emailed_at)) {
        return refused('claimId', ErrorCode.CONTACT_EMAIL_TOO_SOON, 429)
    }

    const code = newContactCode()
    const codeHash = hashContactCode(claim.id, code)
    // Compare-and-set on the email count, so two quick requests send one email.
    const updated = await db.updateTable('listing_claims')
        .set({
            contact_code_hash: codeHash,
            contact_code_attempts: 0,
            contact_code_emailed_at: sql`now()`,
            contact_code_emails: claim.contact_code_emails + 1,
            updated_date: sql`now()`
        })
        .where('id', '=', claim.id)
        .where('status', 'in', OPEN_CLAIM_STATUSES)
        .where('contact_verified_at', 'is', null)
        .where('contact_code_emails', '=', claim.contact_code_emails)
        .executeTakeFirst()
    if (Number(updated.numUpdatedRows) !== 1) {
        return refused('claimId', ErrorCode.LISTING_CLAIM_STATUS_CHANGED, 409)
    }

    const email = claimContactCodeEmail({
        clinicNameJa: claim.name_ja,
        clinicNameEn: claim.name_en,
        claimantName: claim.claimant_name,
        claimantTitle: claim.claimant_title,
        code
    })
    try {
        await send({ to, ...email })
    } catch (error) {
        logger.error('Listing claim contact code email failed', {
            claimId: claim.id,
            ...errorLogFields(error)
        })
        // Give the send back, so the claimant can try again at once.
        await db.updateTable('listing_claims')
            .set({
                contact_code_hash: claim.contact_code_hash,
                contact_code_attempts: claim.contact_code_attempts,
                contact_code_emailed_at: claim.contact_code_emailed_at,
                contact_code_emails: claim.contact_code_emails
            })
            .where('id', '=', claim.id)
            .where('contact_code_hash', '=', codeHash)
            .execute()
        return refused('claimId', ErrorCode.INTERNAL_SERVER_ERROR, 502)
    }
    logger.info(`listing claim ${claim.id} contact code emailed`)
    return ok(await reload(claim.id))
}

function isContactVerified(claim: Pick<ClaimRow, 'email_domain_matched' | 'contact_verified_at'>): boolean {
    return claim.email_domain_matched || claim.contact_verified_at !== null
}

/** Ready to send: who they are and one document. The contact check can finish while it waits. */
function isComplete(claim: ClaimRow): boolean {
    return claim.claimant_name !== null
        && claim.claimant_title !== null
        && claim.attested_at !== null
        && claim.document_kind !== null
        && claim.document_object_key !== null
}

export async function submitListingClaim(claimId: string, access: ListingAccess): Promise<Result<ListingClaim>> {
    const draft = await ownDraft(claimId, access)
    if (draft.hasErrors) {
        return draft as Result<never>
    }
    if (!isComplete(draft.data)) {
        return refused('claimId', ErrorCode.LISTING_CLAIM_INCOMPLETE, 400)
    }
    const updated = await db.updateTable('listing_claims')
        .set({ status: CLAIM_STATUS.PENDING, submitted_at: sql`now()`, updated_date: sql`now()` })
        .where('id', '=', draft.data.id)
        .where('status', '=', CLAIM_STATUS.DRAFT)
        .executeTakeFirst()
    if (Number(updated.numUpdatedRows) !== 1) {
        return refused('claimId', ErrorCode.LISTING_CLAIM_STATUS_CHANGED, 409)
    }
    logger.info(`DB-UPDATE: listing claim ${draft.data.id} submitted`)
    return ok(await reload(draft.data.id))
}

export async function withdrawListingClaim(claimId: string, access: ListingAccess): Promise<Result<ListingClaim>> {
    const claim = await ownClaim(claimId, access)
    if (claim === undefined) {
        return refused('claimId', ErrorCode.NOT_FOUND, 404)
    }
    const updated = await db.updateTable('listing_claims')
        .set({ status: CLAIM_STATUS.WITHDRAWN, contact_code_hash: null, updated_date: sql`now()` })
        .where('id', '=', claim.id)
        .where('status', 'in', OPEN_CLAIM_STATUSES)
        .executeTakeFirst()
    if (Number(updated.numUpdatedRows) !== 1) {
        return refused('claimId', ErrorCode.LISTING_CLAIM_STATUS_CHANGED, 409)
    }
    if (claim.document_object_key !== null && await deleteClaimDocument(claim.document_object_key)) {
        await db.updateTable('listing_claims')
            .set({ document_object_key: null })
            .where('id', '=', claim.id)
            .execute()
    }
    return ok(await reload(claim.id))
}

// Moderators

export async function listListingClaims(status: ListingClaimStatus): Promise<ListingClaimReview[]> {
    const rows = await claimQuery()
        .where('claim.status', '=', claimStatusFromGql(status))
        .orderBy(sql`coalesce(claim.submitted_at, claim.created_date)`)
        .limit(LIST_LIMIT)
        .execute()
    return rows.map(reviewFromRow)
}

export async function getListingClaimReview(claimId: string): Promise<ListingClaimReview | null> {
    if (!UUID_REGEX.test(claimId)) {
        return null
    }
    const row = await claimQuery().where('claim.id', '=', claimId).executeTakeFirst()
    return row === undefined ? null : reviewFromRow(row)
}

export async function listingClaimDocumentUrl(claimId: string, apiBaseUrl: string): Promise<string | null> {
    if (!UUID_REGEX.test(claimId)) {
        return null
    }
    const row = await db.selectFrom('listing_claims')
        .select(['document_object_key', 'document_content_type'])
        .where('id', '=', claimId)
        .executeTakeFirst()
    if (row?.document_object_key === null || row?.document_object_key === undefined) {
        return null
    }
    return claimDocumentDownloadUrl(
        row.document_object_key,
        row.document_content_type ?? 'application/pdf',
        apiBaseUrl
    )
}

/**
 * A new code for the moderator to read out on the clinic's listed phone. Only an open claim that
 * still needs the contact check gets one. The plain code is returned once and not stored.
 */
export async function startListingClaimCall(claimId: string): Promise<Result<string>> {
    if (!UUID_REGEX.test(claimId)) {
        return refused('claimId', ErrorCode.NOT_FOUND, 404)
    }
    const code = newContactCode()
    const updated = await db.updateTable('listing_claims')
        .set({ contact_code_hash: hashContactCode(claimId, code), contact_code_attempts: 0, updated_date: sql`now()` })
        .where('id', '=', claimId)
        .where('status', 'in', OPEN_CLAIM_STATUSES)
        .where('email_domain_matched', '=', false)
        .where('contact_verified_at', 'is', null)
        .executeTakeFirst()
    if (Number(updated.numUpdatedRows) !== 1) {
        return refused('claimId', ErrorCode.LISTING_CLAIM_STATUS_CHANGED, 409)
    }
    return ok(code)
}

/** Makes the claimant the facility's owner and marks the facility verified, in the caller's transaction. */
async function grantOwnership(transaction: Transaction<Database>, claim: ClaimRow, decidedBy: string): Promise<void> {
    const existing = await transaction.selectFrom('clinic_memberships')
        .select('id')
        .where('facility_id', '=', claim.facility_id)
        .where(eb => eb.or([eb('auth0_sub', '=', claim.auth0_sub), eb('invited_email', '=', claim.email)]))
        .executeTakeFirst()
    if (existing === undefined) {
        await transaction.insertInto('clinic_memberships')
            .values({
                facility_id: claim.facility_id,
                invited_email: claim.email,
                auth0_sub: claim.auth0_sub,
                claimed_at: sql`now()`,
                invited_by: decidedBy,
                role: MEMBERSHIP_ROLE.OWNER
            })
            .execute()
    } else {
        await transaction.updateTable('clinic_memberships')
            .set({ role: MEMBERSHIP_ROLE.OWNER, auth0_sub: claim.auth0_sub, claimed_at: sql`coalesce(claimed_at, now())` })
            .where('id', '=', existing.id)
            .execute()
    }
    await transaction.insertInto('facility_verifications')
        .values({ facility_id: claim.facility_id, source: 'claim', claim_id: claim.id, verified_by: decidedBy })
        .onConflict(conflict => conflict.column('facility_id').doNothing())
        .execute()
}

export async function decideListingClaim(
    input: DecideListingClaimInput,
    decidedBy: string
): Promise<Result<ListingClaimReview>> {
    if (!UUID_REGEX.test(input.claimId)) {
        return refused('claimId', ErrorCode.NOT_FOUND, 404)
    }
    const note = boundedText(input.note, DECISION_NOTE_MAX)
    if (!input.approve && note === null) {
        return refused('note', ErrorCode.DECISION_NOTE_REQUIRED, 400)
    }
    if (typeof input.note === 'string' && input.note.trim().length > DECISION_NOTE_MAX) {
        return refused('note', ErrorCode.INVALID_INPUT, 400)
    }

    const decided = await db.transaction().execute(async transaction => {
        const claim = await claimQuery(transaction).where('claim.id', '=', input.claimId).executeTakeFirst()
        if (claim === undefined) {
            return refused<ClaimRow>('claimId', ErrorCode.NOT_FOUND, 404)
        }
        // Approval needs the contact check; the compare-and-set below keeps it from changing under us.
        if (input.approve && !isContactVerified(claim)) {
            return refused<ClaimRow>('claimId', ErrorCode.LISTING_CLAIM_INCOMPLETE, 409)
        }
        const updated = await transaction.updateTable('listing_claims')
            .set({
                status: input.approve ? CLAIM_STATUS.APPROVED : CLAIM_STATUS.REJECTED,
                decided_by: decidedBy,
                decided_at: sql`now()`,
                decision_note: note,
                contact_code_hash: null,
                updated_date: sql`now()`
            })
            .where('id', '=', claim.id)
            .where('status', '=', CLAIM_STATUS.PENDING)
            .executeTakeFirst()
        if (Number(updated.numUpdatedRows) !== 1) {
            return refused<ClaimRow>('claimId', ErrorCode.LISTING_CLAIM_STATUS_CHANGED, 409)
        }
        if (input.approve) {
            await grantOwnership(transaction, claim, decidedBy)
        }
        return ok(claim)
    })
    if (decided.hasErrors) {
        return decided as Result<never>
    }
    logger.info(`DB-UPDATE: listing claim ${input.claimId} ${input.approve ? 'approved' : 'rejected'}`)
    const review = await getListingClaimReview(input.claimId)
    return review === null ? refused('claimId', ErrorCode.NOT_FOUND, 404) : ok(review)
}
