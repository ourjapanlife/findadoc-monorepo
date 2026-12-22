import * as gqlTypes from '@findadoc/graphql'
import { hasUsableMapPin, normalizePaymentOptions } from '@findadoc/utils'
import { ErrorCode, Result, type Error as ValidationError } from '../result.js'
import {
    isValidHpInput,
    validateApprovalProfessionalFields,
    validateCreateSubmissionInputs,
    validateIdInput,
    validateOpenCorrectionCountIds,
    validateSubmissionSearchFilters,
    validateUpdateSubmissionInput
} from '../validation/validateSubmissions.js'
import { logger, errorLogFields } from '../logger.js'
import { createAuditLog } from './auditLogServiceSupabase.js'
import { submissionAuditValue } from './submissionAudit.js'
import { submissionRetainUntil } from '../submissions/notesRetention.js'
import { sql, type SelectQueryBuilder, type Transaction } from 'kysely'
import type { Database } from '../typeDefs/kyselyTypes.js'
import {
    SUBMISSION_KIND,
    SUBMISSION_STATUS,
    type SubmissionKindEnum,
    type SubmissionStatusEnum,
    type SubmissionsTable
} from '../typeDefs/kyselyTypes.js'
import type { Selectable, UpdateObject } from 'kysely'
import { db } from '../kyselyClient.js'
import { submissionFromRow } from '../services/mappersEntityService.js'
import { asJsonb } from '../../utils/dbUtils.js'
import { licenseColumnsForDegrees } from '../licenses/professionalLicense.js'
import { canonicalMapsFields } from '../places/mapsLink.js'
import { googlePlaceIdOrNull, UUID_REGEX } from '../validation/validateFacility.js'
import { isPublishedLocale, uniqueLocales } from '../languages/publishedLocales.js'
import { databaseOrderColumn, SUBMISSION_ORDER_COLUMNS } from '../search/orderColumn.js'
import { likeContainsPattern, listQueryValue } from '../search/listQuery.js'
import { contactForStorage, facilityPartialForStorage } from './facilityService.js'
import { approveCorrectionInTransaction, CorrectionApprovalRejected } from './facilityCorrectionService.js'
import { cityExists } from './cityService.js'
import { notifySlackOfSubmission } from '../submissions/slackNotice.js'

type SubmissionStatusFlag = keyof Pick<
    gqlTypes.SubmissionSearchFilters,
    'isUnderReview' | 'isApproved' | 'isRejected'
>

type SubmissionStatusFlags = Partial<Pick<gqlTypes.SubmissionSearchFilters, SubmissionStatusFlag>>

class SubmissionApprovalValidationError extends Error {
    readonly validationErrors: ValidationError[]

    constructor(validationErrors: ValidationError[]) {
        super('APPROVAL_VALIDATION')
        this.validationErrors = validationErrors
    }
}

/**
 * Maps GraphQL status flags to DB status values.
 * Shared by search filters and submission updates.
 */
const SUBMISSION_STATUS_FILTERS: ReadonlyArray<
    readonly [SubmissionStatusFlag, SubmissionStatusEnum]
> = [
    ['isUnderReview', SUBMISSION_STATUS.UNDER_REVIEW],
    ['isApproved', SUBMISSION_STATUS.APPROVED],
    ['isRejected', SUBMISSION_STATUS.REJECTED]
]

/** Partial-match filters applied with ilike on the submissions table. */
const SUBMISSION_ILIKE_QUERY_FILTERS = [
    { flag: 'googleMapsUrl' as const, column: 'google_maps_url' },
    { flag: 'healthcareProfessionalName' as const, column: 'healthcare_professional_name' }
] as const

/** Exact-match filters applied with eq on the submissions table. */
const SUBMISSION_EQ_QUERY_FILTERS = [
    { flag: 'createdDate' as const, column: 'created_date' },
    { flag: 'updatedDate' as const, column: 'updated_date' }
] as const

/**
 * Resolves at most one DB status from GraphQL boolean status flags.
 * Single-pass: O(n) with no intermediate arrays.
 */
function resolveSubmissionStatusFilter(
    flags: SubmissionStatusFlags,
    onConflict?: () => never
): SubmissionStatusEnum | undefined {
    let resolved: SubmissionStatusEnum | undefined

    for (const [flag, status] of SUBMISSION_STATUS_FILTERS) {
        if (!flags[flag]) {
            continue
        }

        if (resolved) {
            if (onConflict) {
                onConflict()
            }

            throw Object.assign(new Error('Conflicting status filters'), { httpStatus: 400 })
        }

        resolved = status
    }

    return resolved
}

/**
 * The facility a listing keeps after a professionals save. On an open listing the professional's
 * first linked facility is the one approval uses: the moderator can keep the submitter's pick,
 * choose another, or unlink it. Once approval has decided (status APPROVED, or a professional
 * created as hps_id) the facility is fixed, and a different one is refused instead of being
 * stored where approval would not apply it to the professional.
 */
function listingFacilityAfterUpdate(
    current: Pick<Selectable<SubmissionsTable>, 'status' | 'hps_id' | 'facilities_id'>,
    healthcareProfessionals: gqlTypes.CreateHealthcareProfessionalInput[] | null | undefined
): string | null {
    const requested = healthcareProfessionals?.[0]?.facilityIds?.[0] ?? null
    const decided = current.status === SUBMISSION_STATUS.APPROVED || current.hps_id !== null
    if (!decided) {
        return requested
    }
    // UUID_REGEX accepts uppercase hex, and Postgres returns uuids in lowercase.
    if (requested?.toLowerCase() !== current.facilities_id?.toLowerCase()) {
        refuseUpdate('healthcareProfessionals[0].facilityIds', ErrorCode.SUBMISSION_FACILITY_LOCKED, 409)
    }
    return current.facilities_id
}

/**
 * The update for the fields every submission shares. Typed as the table's update object, so a
 * misspelled column, or a value of the wrong type, fails typecheck.
 */
function buildSubmissionUpdatePatch(
    current: Pick<Selectable<SubmissionsTable>, 'status' | 'created_date' | 'kind' | 'hps_id' | 'facilities_id'>,
    fieldsToUpdate: Partial<gqlTypes.UpdateSubmissionInput>
): UpdateObject<Database, 'submissions'> {
    const nextStatus = resolveSubmissionStatusFilter(fieldsToUpdate, () => {
        throw new Error('INVALID_INPUT')
    }) ?? current.status
    const patch: UpdateObject<Database, 'submissions'> = {
        updated_date: new Date().toISOString(),
        status: nextStatus
    }

    // A decision starts the notes clock, and a reopen puts the submit-time cap back.
    if (nextStatus !== current.status) {
        patch.retain_until = submissionRetainUntil(nextStatus, current.created_date)
    }

    if (fieldsToUpdate.googleMapsUrl !== undefined) {
        patch.google_maps_url = fieldsToUpdate.googleMapsUrl
    }
    if (fieldsToUpdate.healthcareProfessionalName !== undefined) {
        patch.healthcare_professional_name = fieldsToUpdate.healthcareProfessionalName
    }
    if (fieldsToUpdate.notes !== undefined) {
        patch.notes = fieldsToUpdate.notes
    }

    if (fieldsToUpdate.spokenLanguages !== undefined) {
        patch.spoken_languages = asJsonb<gqlTypes.Locale[]>(fieldsToUpdate.spokenLanguages ?? [])
    }

    if (fieldsToUpdate.healthcareProfessionals !== undefined) {
        patch.healthcare_professionals_partial = asJsonb(fieldsToUpdate.healthcareProfessionals ?? [])
        if (current.kind === SUBMISSION_KIND.LISTING) {
            patch.facilities_id = listingFacilityAfterUpdate(current, fieldsToUpdate.healthcareProfessionals)
        }
    }

    if (fieldsToUpdate.facility !== undefined) {
        // Contact.googleMapsUrl is non-null on FacilitySubmission. Normalize so a
        // ContactInput that omits address or Maps URL still round-trips.
        patch.facility_partial = asJsonb(facilityPartialForStorage(fieldsToUpdate.facility))
    }

    return patch
}

/**
 * Builds a minimal, empty address object.
 * Used when a submission does not contain address details,
 * but a complete shape is required to avoid null references.
 */
function createBlankAddress(): gqlTypes.PhysicalAddressInput {
    return {
        addressLine1En: '',
        addressLine2En: '',
        addressLine1Ja: '',
        addressLine2Ja: '',
        cityEn: '',
        cityJa: '',
        prefectureEn: '',
        prefectureJa: '',
        postalCode: ''
    }
}

/**
 * Builds a minimal contact object.
 * Ensures all required fields are defined, even if empty.
 * @param googleMapsUrl Optional pre-filled Google Maps URL.
 */

async function canonicalizeSubmissionMapsUrls(
    fields: Partial<gqlTypes.UpdateSubmissionInput>
): Promise<Partial<gqlTypes.UpdateSubmissionInput>> {
    const resolved = new Map<string, string>()
    const storedUrl = async (url: string) => {
        const key = url.trim()
        const cached = resolved.get(key)
        if (cached !== undefined) { return cached }
        const maps = await canonicalMapsFields(key)
        resolved.set(key, maps.url)
        return maps.url
    }

    const next: Partial<gqlTypes.UpdateSubmissionInput> = { ...fields }
    if (typeof next.googleMapsUrl === 'string') {
        next.googleMapsUrl = await storedUrl(next.googleMapsUrl)
    }
    if (next.facility?.contact) {
        next.facility = {
            ...next.facility,
            contact: {
                ...next.facility.contact,
                googleMapsUrl: await storedUrl(next.facility.contact.googleMapsUrl ?? '')
            }
        }
    }
    return next
}

function mapsUrlForApprovalFacility(submission: {
    google_maps_url: string | null
    facility_partial: gqlTypes.CreateFacilityInput | null
}): string {
    if (submission.facility_partial) {
        return submission.facility_partial.contact.googleMapsUrl ?? ''
    }
    return submission.google_maps_url ?? ''
}

/**
 * The draft facility for an online-only clinic a visitor named by its website. It is marked online, so
 * moderation opens it with no address or pin, and the moderator fills its names and phone from the site.
 */
function onlineClinicDraft(website: string | null | undefined) {
    const trimmed = website?.trim()
    if (!trimmed) {
        return null
    }
    return asJsonb(facilityPartialForStorage({
        nameEn: '',
        nameJa: '',
        online: true,
        contact: { ...createBlankContact(), website: trimmed },
        healthcareProfessionalIds: []
    }))
}

function createBlankContact(googleMapsUrl?: string): gqlTypes.ContactInput {
    return {
        address: createBlankAddress(),
        email: '',
        phone: '',
        website: '',
        googleMapsUrl: googleMapsUrl ?? ''
    }
}

/**
 * Deduplicates and sanitizes a list of locale codes.
 * Removes null/undefined entries and returns unique Locale values.
 * @param locales Possibly null or undefined list of Locale values.
 * @returns Array of unique, valid locales.
 */
/** REQUIRED errors for a submission facility whose name is blank once trimmed, as on facility create. */
export function blankFacilityNameErrors(
    facility: Pick<gqlTypes.CreateFacilityInput, 'nameEn' | 'nameJa'>
): ValidationError[] {
    const fields = [['nameEn', facility.nameEn], ['nameJa', facility.nameJa]] as const
    return fields
        .filter(([, name]) => !(name ?? '').trim())
        .map(([field]) => ({ field, errorCode: ErrorCode.REQUIRED, httpStatus: 400 }))
}

function sanitizeLocales(locales: (gqlTypes.Locale | null | undefined)[] | null | undefined): gqlTypes.Locale[] {
    if (!locales) { return [] }
    // Filter out null/undefined entries
    const clean = locales.filter((local): local is gqlTypes.Locale => !!local)

    return Array.from(new Set(clean))
}

/**
 * Applies filtering logic to a query on the `submissions` table.
 * Filter definitions live in SUBMISSION_*_QUERY_FILTERS and SUBMISSION_STATUS_FILTERS.
 */
function applySubmissionQueryFilters<O>(
  queryBuilder: SelectQueryBuilder<Database, 'submissions', O>,
  filters: gqlTypes.SubmissionSearchFilters
): SelectQueryBuilder<Database, 'submissions', O> {
    let query = queryBuilder

    for (const { flag, column } of SUBMISSION_ILIKE_QUERY_FILTERS) {
        const value = filters[flag]

        if (value) {
            query = query.where(column, 'ilike', `%${value}%`)
        }
    }

    const status = resolveSubmissionStatusFilter(filters)

    if (status) {
        query = query.where('status', '=', status)
    }

    // New and open are filters only: an update still sets one status flag.
    if (filters.isPending) {
        query = query.where('status', '=', SUBMISSION_STATUS.PENDING)
    }

    if (filters.isOpen) {
        query = query.where('status', 'in', OPEN_SUBMISSION_STATUSES)
    }

    if (filters.kind) {
        query = query.where('kind', '=', storedSubmissionKind(filters.kind))
    }

    // Any of the chosen queues: the moderation dashboard's status chip.
    const queues = [...new Set(filters.queues ?? [])]
    if (queues.length > 0) {
        query = query.where(eb => eb.or(queues.map(queue => {
            const { kind, statuses } = SUBMISSION_QUEUE_ROWS[queue]
            const inStatuses = eb('status', 'in', statuses)
            return kind === undefined ? inStatuses : eb.and([eb('kind', '=', kind), inStatuses])
        })))
    }

    if (filters.facilityId) {
        query = query.where('facilities_id', '=', filters.facilityId)
    }

    const text = listQueryValue(filters.query)
    if (text !== null) {
        query = applySubmissionTextQuery(query, likeContainsPattern(text))
    }

    for (const { flag, column } of SUBMISSION_EQ_QUERY_FILTERS) {
        const value = filters[flag]

        if (value) {
            query = query.where(column, '=', value)
        }
    }

    return query
}

/**
 * The moderation search box. Matches the id, the submitted professional name, the submitted clinic
 * names, and the name of the clinic the row is linked to, which is how a correction names its clinic.
 */
function applySubmissionTextQuery<O>(
    queryBuilder: SelectQueryBuilder<Database, 'submissions', O>,
    pattern: string
): SelectQueryBuilder<Database, 'submissions', O> {
    return queryBuilder.where(eb => eb.or([
        eb(sql<string>`submissions.id::text`, 'ilike', pattern),
        eb('submissions.healthcare_professional_name', 'ilike', pattern),
        eb(sql<string>`submissions.facility_partial->>'nameEn'`, 'ilike', pattern),
        eb(sql<string>`submissions.facility_partial->>'nameJa'`, 'ilike', pattern),
        eb.exists(eb.selectFrom('facilities')
            .select('facilities.id')
            .whereRef('facilities.id', '=', 'submissions.facilities_id')
            .where(inner => inner.or([
                inner('facilities.name_en', 'ilike', pattern),
                inner('facilities.name_ja', 'ilike', pattern)
            ])))
    ]))
}

/** A submission nobody has decided yet: new, or under review. */
const OPEN_SUBMISSION_STATUSES: SubmissionStatusEnum[] = [SUBMISSION_STATUS.PENDING, SUBMISSION_STATUS.UNDER_REVIEW]

/**
 * The rows each moderation queue holds. New and For review are listings only, because visitor
 * corrections wait in User feedback. Approved and Rejected hold both kinds.
 */
const SUBMISSION_QUEUE_ROWS: Record<
    gqlTypes.SubmissionQueue,
    { kind?: SubmissionKindEnum, statuses: SubmissionStatusEnum[] }
> = {
    [gqlTypes.SubmissionQueue.New]: { kind: SUBMISSION_KIND.LISTING, statuses: [SUBMISSION_STATUS.PENDING] },
    [gqlTypes.SubmissionQueue.ForReview]: { kind: SUBMISSION_KIND.LISTING, statuses: [SUBMISSION_STATUS.UNDER_REVIEW] },
    [gqlTypes.SubmissionQueue.Approved]: { statuses: [SUBMISSION_STATUS.APPROVED] },
    [gqlTypes.SubmissionQueue.Rejected]: { statuses: [SUBMISSION_STATUS.REJECTED] },
    [gqlTypes.SubmissionQueue.UserFeedback]: { kind: SUBMISSION_KIND.CORRECTION, statuses: OPEN_SUBMISSION_STATUSES }
}

/**
 * Open corrections per facility, in one grouped query. The moderation queue uses it to show
 * that a clinic has several reports, so a moderator handles them together.
 */
export async function countOpenCorrectionsByFacility(
    facilityIds: readonly string[]
): Promise<Result<gqlTypes.OpenCorrectionCount[]>> {
    const validation = validateOpenCorrectionCountIds(facilityIds)
    if (validation.hasErrors) {
        return { data: [], hasErrors: true, errors: validation.errors }
    }
    if (facilityIds.length === 0) {
        return { data: [], hasErrors: false }
    }

    try {
        const rows = await db.selectFrom('submissions')
            .select(['facilities_id', eb => eb.fn.countAll<string>().as('count')])
            .where('kind', '=', SUBMISSION_KIND.CORRECTION)
            .where('status', 'in', OPEN_SUBMISSION_STATUSES)
            .where('facilities_id', 'in', [...new Set(facilityIds)])
            .groupBy('facilities_id')
            .execute()

        const counts = rows.flatMap(row => (row.facilities_id === null
            ? []
            : [{ facilityId: row.facilities_id, count: Number(row.count) }]))
        return { data: counts, hasErrors: false }
    } catch (error) {
        logger.error('ERROR: countOpenCorrectionsByFacility', errorLogFields(error))
        return {
            data: [],
            hasErrors: true,
            errors: [{ field: 'openCorrectionCounts', errorCode: ErrorCode.INTERNAL_SERVER_ERROR, httpStatus: 500 }]
        }
    }
}

function storedSubmissionKind(kind: gqlTypes.SubmissionKind): SubmissionKindEnum {
    return kind === gqlTypes.SubmissionKind.Correction ? SUBMISSION_KIND.CORRECTION : SUBMISSION_KIND.LISTING
}

/** Update fields that describe a new listing. A correction refuses them. */
const LISTING_ONLY_UPDATE_FIELDS = [
    'googleMapsUrl',
    'healthcareProfessionalName',
    'spokenLanguages',
    'facility',
    'healthcareProfessionals'
] as const satisfies ReadonlyArray<keyof gqlTypes.UpdateSubmissionInput>

class SubmissionUpdateRefused extends Error {
    constructor(readonly validationErrors: ValidationError[]) {
        super('SUBMISSION_UPDATE_REFUSED')
    }
}

function refuseUpdate(field: string, errorCode: ErrorCode, httpStatus = 400): never {
    throw new SubmissionUpdateRefused([{ field, errorCode, httpStatus }])
}

/**
 * The extra patch for a correction update: the city a moderator chose. retain_until comes from
 * buildSubmissionUpdatePatch, as on a listing. A listing refuses correctionCityId. A correction
 * refuses notes: they are the visitor's text, and a moderator must not overwrite or clear them.
 * Typed as the table's update object, so a misspelled column fails typecheck.
 */
async function correctionUpdatePatch(
    current: Selectable<SubmissionsTable>,
    fields: Partial<gqlTypes.UpdateSubmissionInput>
): Promise<UpdateObject<Database, 'submissions'>> {
    const cityId = fields.correctionCityId

    if (current.kind !== SUBMISSION_KIND.CORRECTION) {
        if (cityId !== undefined && cityId !== null) {
            refuseUpdate('correctionCityId', ErrorCode.SUBMISSION_KIND_MISMATCH)
        }
        return {}
    }

    const listingField = LISTING_ONLY_UPDATE_FIELDS.find(field => fields[field] !== undefined && fields[field] !== null)
    if (listingField !== undefined) {
        refuseUpdate(listingField, ErrorCode.SUBMISSION_KIND_MISMATCH)
    }
    // Null would clear the note too, so any value is refused.
    if (fields.notes !== undefined) {
        refuseUpdate('notes', ErrorCode.SUBMISSION_KIND_MISMATCH)
    }

    const patch: UpdateObject<Database, 'submissions'> = {}

    if (cityId !== undefined && cityId !== null) {
        if (!(current.correction_reasons ?? []).includes(gqlTypes.FacilityCorrectionReason.WrongCity)) {
            refuseUpdate('correctionCityId', ErrorCode.CORRECTION_FIELD_WITHOUT_REASON)
        }
        if (!UUID_PATTERN.test(cityId) || !(await cityExists(cityId))) {
            refuseUpdate('correctionCityId', ErrorCode.INVALID_ID)
        }
        patch.correction_changes = asJsonb({ ...(current.correction_changes ?? {}), cityId })
    }

    return patch
}

const UUID_PATTERN = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

/**
 * Gets the Submission from the database that matches the id.
 * @param id The ID of the Submission row in the database.
 * @returns A Submission object.
 */
export const getSubmissionById = async (
    id: string
): Promise<Result<gqlTypes.Submission>> => {
    try {
        // An id that is not a uuid cannot match a row. It is NOT_FOUND, not a database error.
        const submissionRow = UUID_PATTERN.test(id)
            ? await db
                .selectFrom('submissions')
                .selectAll()
                .where('id', '=', id)
                .executeTakeFirst()
            : undefined

        if (!submissionRow) {
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: [{ field: 'id', errorCode: ErrorCode.NOT_FOUND, httpStatus: 404 }]
            }
        }

        // Map DB → GQL
        const gqlSubmission = submissionFromRow(submissionRow)

        return { data: gqlSubmission, hasErrors: false }
    } catch (err) {
        logger.error(`ERROR: Error retrieving submission by id ${id}`, errorLogFields(err))
        return {
            data: {} as gqlTypes.Submission,
            hasErrors: true,
            errors: [{
                field: 'getSubmissionById',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

/**
 * Searches for submissions in the database based on provided filters.
 * Returns a paginated list of submissions.
 * This function is designed to serve the GraphQL query that returns only the array of submissions.
 * @param filters The search filters to apply.
 * @returns An object containing data (an array of GraphQL Submissions)
 */
export async function searchSubmissions(
  filters: gqlTypes.SubmissionSearchFilters = {}
): Promise<Result<gqlTypes.Submission[]>> {
    try {
        const validation = validateSubmissionSearchFilters(filters)

        if (validation.hasErrors) {
            return { data: [], hasErrors: true, errors: validation.errors }
        }

        const limit = filters.limit ?? 20
        const offset = filters.offset ?? 0

        let base = applySubmissionQueryFilters(db.selectFrom('submissions').selectAll(), filters)

        const orderBy = filters.orderBy?.[0]
        const orderColumn = databaseOrderColumn(orderBy?.fieldToOrder, SUBMISSION_ORDER_COLUMNS)

        if (orderColumn !== null) {
            base = base.orderBy(sql.ref(orderColumn), orderBy?.orderDirection === 'desc' ? 'desc' : 'asc')
        } else {
            base = base.orderBy('created_date', 'desc')
        }
        // Rows created together share a timestamp, so the id keeps every page stable.
        base = base.orderBy('id', 'asc')

        // Apply pagination
        const rows = await base.limit(limit).offset(offset).execute()

        // Convert DB → GQL
        let listSubmissions = rows.map(row => submissionFromRow(row))

        const langs = (filters.spokenLanguages ?? []).filter((l): l is gqlTypes.Locale => !!l)

        if (langs.length > 0) {
            listSubmissions = listSubmissions.filter(sub =>
                (sub.spokenLanguages ?? []).some(l => langs.includes(l)))
        }

        return { data: listSubmissions, hasErrors: false }
    } catch (err) {
        logger.error('ERROR: searchSubmissions', { ...errorLogFields(err), filterKeys: Object.keys(filters) })
        return {
            data: [],
            hasErrors: true,
            errors: [{
                field: 'searchSubmissions',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

/**
 * Gets the total count of submissions matching the given filters.
 * Reuses applySubmissionQueryFilters so count and search stay in sync.
 */
export async function countSubmissions(
  filters: gqlTypes.SubmissionSearchFilters = {}
): Promise<Result<number>> {
    try {
        const validation = validateSubmissionSearchFilters(filters)

        if (validation.hasErrors) {
            return { data: 0, hasErrors: true, errors: validation.errors }
        }

        // Apply the same filtering logic as searchSubmissions
        const { count } = await applySubmissionQueryFilters(
            db.selectFrom('submissions').select(eb => eb.fn.countAll<string>().as('count')),
            filters
        ).executeTakeFirstOrThrow()

        // Postgres returns count(*) as a bigint string.
        return { data: Number(count), hasErrors: false }
    } catch (err) {
        logger.error('ERROR: countSubmissions', { ...errorLogFields(err), filterKeys: Object.keys(filters) })
        return {
            data: 0,
            hasErrors: true,
            errors: [{
                field: 'countSubmissions',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

/**
 * The facility when it exists and is not archived, else undefined. Locks the row for the rest of the transaction.
 * `allowHidden` is for moderators: a hidden facility is left out of the public directory, so a
 * visitor's submission cannot name one, but approval may still link a doctor to it.
 */
async function activeFacility(
    transaction: Transaction<Database>,
    facilityId: string,
    options: { allowHidden: boolean }
): Promise<{ name_en: string } | undefined> {
    const facility = await transaction.selectFrom('facilities')
        .select(['id', 'name_en', 'archived_at', 'hidden_at'])
        .where('id', '=', facilityId)
        .forShare()
        .executeTakeFirst()

    const isActive = facility !== undefined && facility.archived_at === null
        && (options.allowHidden || facility.hidden_at === null)
    return isActive ? facility : undefined
}

/** True when the facility exists and is not archived. See activeFacility. */
async function isActiveFacility(
    transaction: Transaction<Database>,
    facilityId: string,
    options: { allowHidden: boolean }
): Promise<boolean> {
    return await activeFacility(transaction, facilityId, options) !== undefined
}

/**
 * Creates a listing submission. `allowWrite` is asked once the input is valid, before any Maps lookup
 * or write, so a signed-out visitor's budget is spent only on a submission that could be saved.
 */
export const createSubmission = async (
    submissionInput: gqlTypes.CreateSubmissionInput,
    updatedBy: string,
    options: { allowWrite?: () => boolean } = {}
): Promise<Result<gqlTypes.Submission>> => {
    try {
        const validationResults = validateCreateSubmissionInputs(submissionInput)

        // Filter out validation errors related to ID (not user-supplied)
        const filteredErrors = (validationResults.errors ?? []).filter(e => e.field !== 'id')

        if (validationResults.hasErrors && filteredErrors.length > 0) {
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: filteredErrors
            }
        }

        if (options.allowWrite !== undefined && !options.allowWrite()) {
            logger.warn('Signed-out submission limit reached')
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: [{ field: 'clientIp', errorCode: ErrorCode.TOO_MANY_REQUESTS, httpStatus: 429 }]
            }
        }

        const mapsUrl = await canonicalMapsFields(submissionInput.googleMapsUrl)
        const facilityId = submissionInput.facilityId ?? null

        const created = await db.transaction().execute(async transaction => {
            // A picked facility must still be in the directory. FOR SHARE keeps it from being archived meanwhile.
            const facility = facilityId === null
                ? undefined
                : await activeFacility(transaction, facilityId, { allowHidden: false })

            if (facilityId !== null && facility === undefined) {
                return null
            }

            // Insert submission
            const createdDate = new Date().toISOString()
            const insertedSubmission = await transaction
                .insertInto('submissions')
                .values({
                    status: SUBMISSION_STATUS.PENDING,
                    google_maps_url: mapsUrl.url,
                    healthcare_professional_name: submissionInput.healthcareProfessionalName ?? '',
                    spoken_languages: asJsonb<gqlTypes.Locale[]>(submissionInput.spokenLanguages ?? []),
                    facility_partial: onlineClinicDraft(submissionInput.onlineClinicWebsite),
                    healthcare_professionals_partial: null,
                    hps_id: null,
                    facilities_id: facilityId,
                    notes: submissionInput.notes ?? null,
                    created_date: createdDate,
                    updated_date: createdDate,
                    retain_until: submissionRetainUntil(SUBMISSION_STATUS.PENDING, createdDate)
                })
                .returningAll()
                .executeTakeFirstOrThrow()

            // Map to GraphQL
            const plainGqlSubmission = submissionFromRow(insertedSubmission)
            
            await createAuditLog(transaction, {
                actionType: gqlTypes.ActionType.Create,
                objectType: gqlTypes.ObjectType.Submission,
                updatedBy,
                newValue: submissionAuditValue(plainGqlSubmission)
            })

            return { submission: plainGqlSubmission, createdDate, facilityName: facility?.name_en ?? null }
        })

        if (created === null) {
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: [{ field: 'facilityId', errorCode: ErrorCode.NOT_FOUND, httpStatus: 404 }]
            }
        }

        const gqlSubmission = created.submission
        logger.info(`DB-CREATE: submission ${gqlSubmission.id} created`)
        // Awaited so Lambda does not freeze before the post. It never throws and times out after 3 s.
        await notifySlackOfSubmission({
            id: gqlSubmission.id,
            kind: SUBMISSION_KIND.LISTING,
            createdDate: created.createdDate,
            facilityName: created.facilityName
        })
        return { data: gqlSubmission, hasErrors: false }
    } catch (error) {
        logger.error('ERROR: Error creating submission', errorLogFields(error))
        return {
            data: {} as gqlTypes.Submission,
            hasErrors: true,
            errors: [{
                field: 'createSubmission',
                errorCode: ErrorCode.SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}

/**
 * Updates a submission record in the database.
 *
 * If isApproved=true, this redirects to approveSubmission() before the transaction.
 *
 * TRANSACTION BEHAVIOR:
 * - Throws NOT_FOUND or INVALID_INPUT to signal specific failures
 * - These are caught in the outer catch block and converted to proper Result objects
 * - This pattern avoids multiple return statements inside the transaction
 */
export const updateSubmission = async (
    submissionId: string,
    fieldsToUpdate: Partial<gqlTypes.UpdateSubmissionInput>,
    updatedBy: string
): Promise<Result<gqlTypes.Submission>> => {
    try {
        const validation = validateUpdateSubmissionInput(fieldsToUpdate)

        if (validation.hasErrors) {
            logger.warn(`Validation failed for updateSubmission: ${JSON.stringify(validation.errors)}`)
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: validation.errors
            }
        }

        const fields = await canonicalizeSubmissionMapsUrls(fieldsToUpdate)

        // Redirect to approveSubmission if isApproved flag is set
        if (fields.isApproved === true) {
            return await approveSubmission(submissionId, updatedBy)
        }

        const gqlSubmission = await db.transaction().execute(async transaction => {
            // Load the current submission state
            const currentSubmission = await transaction
                .selectFrom('submissions')
                .selectAll()
                .where('id', '=', submissionId)
                .executeTakeFirst()

            if (!currentSubmission) {
                throw new Error('NOT_FOUND')
            }

            // An approved submission is the record of what approval published, so it is read-only.
            // A later change is made on the facility or professional it created.
            if (currentSubmission.status === SUBMISSION_STATUS.APPROVED) {
                refuseUpdate('status', ErrorCode.SUBMISSION_ALREADY_APPROVED, 409)
            }

            // Map boolean flags to status via SUBMISSION_STATUS_FILTERS
            const patch = {
                ...buildSubmissionUpdatePatch(currentSubmission, fields),
                ...await correctionUpdatePatch(currentSubmission, fields)
            }

            // Compare-and-set on the status and hps_id read above, so two moderators cannot both
            // decide, and an approval in between (which sets hps_id) refuses a stale save instead of
            // letting it change a submission that is now read-only.
            const updatedSubmission = await transaction
                .updateTable('submissions')
                .set(patch)
                .where('id', '=', submissionId)
                .where('status', '=', currentSubmission.status)
                .where(eb => currentSubmission.hps_id === null
                    ? eb('hps_id', 'is', null)
                    : eb('hps_id', '=', currentSubmission.hps_id))
                .returningAll()
                .executeTakeFirst()

            if (updatedSubmission === undefined) {
                // Read again to tell an approval apart from any other change: an approval makes the
                // submission read-only, and the form leaves for the dashboard on that code.
                const latest = await transaction
                    .selectFrom('submissions')
                    .select('status')
                    .where('id', '=', submissionId)
                    .executeTakeFirst()
                refuseUpdate('status', latest?.status === SUBMISSION_STATUS.APPROVED
                    ? ErrorCode.SUBMISSION_ALREADY_APPROVED
                    : ErrorCode.SUBMISSION_STATUS_CHANGED, 409)
            }

            // Map to GraphQL for audit log
            const oldGqlSubmission = submissionFromRow(currentSubmission)
            const newGqlSubmission = submissionFromRow(updatedSubmission)

            // Create audit log entry
            await createAuditLog(transaction, {
                actionType: gqlTypes.ActionType.Update,
                objectType: gqlTypes.ObjectType.Submission,
                updatedBy,
                oldValue: submissionAuditValue(oldGqlSubmission),
                newValue: submissionAuditValue(newGqlSubmission)
            })

            return newGqlSubmission
        })

        return { data: gqlSubmission, hasErrors: false }
    } catch (error) {
        if (error instanceof SubmissionUpdateRefused) {
            return { data: {} as gqlTypes.Submission, hasErrors: true, errors: error.validationErrors }
        }

        const errorMessage = (error as Error).message

        // Handle NOT_FOUND error
        if (errorMessage === 'NOT_FOUND') {
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: [{ field: 'id', errorCode: ErrorCode.NOT_FOUND, httpStatus: 404 }]
            }
        }

        // Handle INVALID_INPUT error (multiple status flags)
        if (errorMessage === 'INVALID_INPUT') {
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: [{
                    field: 'status',
                    errorCode: ErrorCode.INVALID_INPUT,
                    httpStatus: 400
                }]
            }
        }

        // Generic error
        logger.error(`ERROR: Error updating submission ${submissionId}`, errorLogFields(error))
        return {
            data: {} as gqlTypes.Submission,
            hasErrors: true,
            errors: [{ field: 'updateSubmission', errorCode: ErrorCode.SERVER_ERROR, httpStatus: 500 }]
        }
    }
}

/**
 * Creates the submitted professional inside the approval transaction and links it to the facility,
 * so a failure rolls back the whole approval. Returns its id, or undefined when the draft has no names.
 */
async function tryCreateHealthcareProfessionalForSubmissionInTransaction(
    transaction: Transaction<Database>,
    current: Selectable<SubmissionsTable>,
    finalFacilityId: string
): Promise<string | undefined> {
    if (current.hps_id) {
        return undefined
    }

    // Approval already required both names, degrees, and specialties on this professional.
    // The submitter's free-text name is not used: it is one name in an unknown script.
    let hpInput: gqlTypes.CreateHealthcareProfessionalInput | null = null
    const firstHp = current.healthcare_professionals_partial?.[0]

    if (firstHp && Array.isArray(firstHp.names) && firstHp.names.length > 0) {
        hpInput = {
            names: firstHp.names,
            spokenLanguages: sanitizeLocales(
                (firstHp.spokenLanguages ?? []) as (gqlTypes.Locale | null | undefined)[]
            ),
            degrees: firstHp.degrees ?? [],
            specialties: firstHp.specialties ?? [],
            gender: firstHp.gender ?? gqlTypes.Gender.Unknown,
            additionalInfoForPatients: firstHp.additionalInfoForPatients ?? '',
            facilityIds: [finalFacilityId]
        }
    }

    if (!isValidHpInput(hpInput)) {
        return undefined
    }

    const licensed = licenseColumnsForDegrees(hpInput!.degrees)
    // Checked here as well as in validateApprovalProfessionalFields, the last check before the insert.
    if (licensed.primaryLicense === null) {
        throw new SubmissionApprovalValidationError([{
            field: 'healthcareProfessionals[0].degrees',
            errorCode: ErrorCode.PRIMARY_LICENSE_REQUIRED,
            httpStatus: 400
        }])
    }
    // Create HP inline in transaction (NO Supabase calls!)
    const insertedHp = await transaction
        .insertInto('hps')
        .values({
            names: asJsonb<gqlTypes.LocalizedName[]>(hpInput!.names),
            degrees: asJsonb<gqlTypes.Degree[]>(licensed.degrees),
            primary_license: licensed.primaryLicense,
            additional_credentials: asJsonb(licensed.additionalCredentials),
            license_review: licensed.licenseReview,
            license_recommendation: licensed.licenseRecommendation,
            specialties: asJsonb<gqlTypes.Specialty[]>(hpInput!.specialties ?? []),
            spoken_languages: asJsonb<gqlTypes.Locale[]>(hpInput!.spokenLanguages ?? []),
            gender: hpInput!.gender ?? gqlTypes.Gender.Unknown,
            email: null,
            created_date: new Date().toISOString(),
            updated_date: new Date().toISOString()
        })
        .returningAll()
        .executeTakeFirstOrThrow()

    // Create HP-Facility relation
    await transaction
        .insertInto('hps_facilities')
        .values({
             
            hps_id: insertedHp.id,
             
            facilities_id: finalFacilityId
        })
        .execute()

    return insertedHp.id
}

/**
 * The existing professionals a moderator chose on a listing, stored as the submitted facility's
 * healthcareProfessionalIds. Approval links these to the facility and creates no professional.
 */
export function chosenHealthcareProfessionalIds(
    submission: Pick<Selectable<SubmissionsTable>, 'facility_partial'>
): string[] {
    const ids = submission.facility_partial?.healthcareProfessionalIds ?? []
    return [...new Set(ids.map(id => id.toLowerCase()))]
}

/**
 * Links the chosen professionals to the approved facility, inside the approval transaction.
 * Each must exist and not be archived, or the approval is refused. Returns the first one, which
 * becomes the submission's healthcare professional.
 */
async function linkChosenHealthcareProfessionalsInTransaction(
    transaction: Transaction<Database>,
    professionalIds: readonly string[],
    facilityId: string
): Promise<string> {
    const refuse = () => new SubmissionApprovalValidationError([{
        field: 'facility.healthcareProfessionalIds',
        errorCode: ErrorCode.NOT_FOUND,
        httpStatus: 404
    }])
    if (professionalIds.some(id => !UUID_REGEX.test(id))) {
        throw refuse()
    }

    const active = await transaction
        .selectFrom('hps')
        .select('id')
        .where('id', 'in', [...professionalIds])
        .where('archived_at', 'is', null)
        .forShare()
        .execute()
    const [firstId] = professionalIds
    if (active.length !== professionalIds.length || firstId === undefined) {
        throw refuse()
    }

    await transaction
        .insertInto('hps_facilities')
        .values(professionalIds.map(id => ({ hps_id: id, facilities_id: facilityId })))
        .onConflict(oc => oc.columns(['hps_id', 'facilities_id']).doNothing())
        .execute()

    return firstId
}

/**
 * Approves a pending listing in one transaction. The facility is the linked one (facilities_id) or a
 * new one from facility_partial. The professional is the existing ones the moderator chose
 * (chosenHealthcareProfessionalIds), linked to that facility, or else a new one from the submitted
 * draft. The submission records both ids, and an audit entry holds the old and new values.
 */
export const approveSubmission = async (
    submissionId: string,
    updatedBy: string
): Promise<Result<gqlTypes.Submission>> => {
    try {
        const preview = await db
            .selectFrom('submissions')
            .select(['facilities_id', 'google_maps_url', 'facility_partial'])
            .where('id', '=', submissionId)
            .executeTakeFirst()

        // Open a short link before the transaction so the row lock is not held during the request.
        const resolvedFrom = preview && !preview.facilities_id
            ? mapsUrlForApprovalFacility(preview).trim()
            : ''
        const resolvedMaps = preview && !preview.facilities_id
            ? await canonicalMapsFields(resolvedFrom)
            : null

        const gqlSubmission = await db.transaction().execute(async transaction => {
            // Fetch current submission
            const currentSubmission = await transaction
                .selectFrom('submissions')
                .selectAll()
                .where('id', '=', submissionId)
                .forUpdate()
                .executeTakeFirst()

            if (!currentSubmission) {
                throw new Error(`Submission not found: ${submissionId}`)
            }

            if (currentSubmission.status === SUBMISSION_STATUS.APPROVED) {
                throw new Error('SUBMISSION_ALREADY_APPROVED')
            }

            // A correction writes only the fields the visitor changed to its facility.
            if (currentSubmission.kind === SUBMISSION_KIND.CORRECTION) {
                const approved = await approveCorrectionInTransaction(transaction, currentSubmission, updatedBy)

                await createAuditLog(transaction, {
                    actionType: gqlTypes.ActionType.Update,
                    objectType: gqlTypes.ObjectType.Submission,
                    updatedBy,
                    oldValue: submissionAuditValue(submissionFromRow(currentSubmission)),
                    newValue: submissionAuditValue(submissionFromRow(approved))
                })

                return submissionFromRow(approved)
            }

            const approvalValidation = validateApprovalProfessionalFields({
                hpsId: currentSubmission.hps_id,
                facilityHealthcareProfessionalIds: currentSubmission.facility_partial?.healthcareProfessionalIds,
                healthcareProfessionals: currentSubmission.healthcare_professionals_partial
            })

            if (approvalValidation.hasErrors) {
                throw new SubmissionApprovalValidationError(approvalValidation.errors ?? [])
            }

            let finalFacilityId = currentSubmission.facilities_id

            // The directory facility the submitter or moderator picked must still be active.
            if (finalFacilityId && !await isActiveFacility(transaction, finalFacilityId, { allowHidden: true })) {
                throw new SubmissionApprovalValidationError([{
                    field: 'facilityId',
                    errorCode: ErrorCode.NOT_FOUND,
                    httpStatus: 404
                }])
            }

            // Create facility if needed
            if (!finalFacilityId) {
                let facilityInput: gqlTypes.CreateFacilityInput

                if (currentSubmission.facility_partial) {
                    facilityInput = currentSubmission.facility_partial as gqlTypes.CreateFacilityInput
                } else {
                    facilityInput = {
                        nameEn: 'Unknown Facility',
                        nameJa: 'Unknown Facility',
                        contact: createBlankContact(currentSubmission.google_maps_url ?? ''),
                        mapLatitude: 0,
                        mapLongitude: 0,
                        healthcareProfessionalIds: []
                    }
                }

                const currentUrl = (facilityInput.contact?.googleMapsUrl ?? '').trim()
                const useResolvedMaps = Boolean(resolvedMaps) && currentUrl === resolvedFrom
                if (useResolvedMaps && resolvedMaps) {
                    facilityInput = {
                        ...facilityInput,
                        contact: {
                            ...facilityInput.contact,
                            googleMapsUrl: resolvedMaps.url
                        }
                    }
                }

                // CRITICAL NESTED TRANSACTION
                // I'm tryin inline inside transaction
                const isOnline = facilityInput.online === true
                // The Maps link decides when it names a place; a place id saved on the
                // submission's facility is the fallback.
                const googlePlaceId = isOnline
                    ? null
                    : ((useResolvedMaps && resolvedMaps ? resolvedMaps.placeId : null)
                        ?? googlePlaceIdOrNull(facilityInput.googlePlaceId))
                // A clinic with an address needs its Google place before it is published.
                if (!isOnline && !googlePlaceId) {
                    throw new SubmissionApprovalValidationError([{
                        field: 'googlePlaceId',
                        errorCode: ErrorCode.PLACE_ID_REQUIRED,
                        httpStatus: 400
                    }])
                }
                // An in-person clinic needs a real pin (facilities_pin_required). The 0,0 placeholder is not one.
                if (!isOnline && !hasUsableMapPin(facilityInput.mapLatitude, facilityInput.mapLongitude)) {
                    throw new SubmissionApprovalValidationError([
                        { field: 'mapLatitude', errorCode: ErrorCode.REQUIRED, httpStatus: 400 },
                        { field: 'mapLongitude', errorCode: ErrorCode.REQUIRED, httpStatus: 400 }
                    ])
                }
                // A visitor's online draft starts with empty names; the moderator fills them before approval.
                const nameErrors = blankFacilityNameErrors(facilityInput)
                if (nameErrors.length > 0) {
                    throw new SubmissionApprovalValidationError(nameErrors)
                }
                const storedContact = contactForStorage(
                    facilityInput.contact ?? createBlankContact(),
                    { clearLocation: isOnline }
                )
                const insertedFacility = await transaction
                    .insertInto('facilities')
                    .values({
                        name_en: facilityInput.nameEn.trim(),
                        name_ja: facilityInput.nameJa.trim(),
                        contact: asJsonb<gqlTypes.ContactInput>(storedContact),
                        map_latitude: isOnline ? null : (facilityInput.mapLatitude ?? null),
                        map_longitude: isOnline ? null : (facilityInput.mapLongitude ?? null),
                        created_date: new Date().toISOString(),
                        updated_date: new Date().toISOString(),
                        payment_options: JSON.stringify(normalizePaymentOptions(facilityInput.paymentOptions)),
                        city_id: null,
                        google_place_id: googlePlaceId,
                        source: null,
                        verification_status: 'UNVERIFIED_LOCATION',
                        supported_languages: JSON.stringify(
                            uniqueLocales(facilityInput.supportedLanguages ?? []).filter(isPublishedLocale)
                        ),
                        online: isOnline
                    })
                    .returningAll()
                    .executeTakeFirstOrThrow()

                finalFacilityId = insertedFacility.id
            }

            // Link the professionals the moderator chose, or create the submitted one.
            let createdHpId: string | undefined
            const chosenProfessionalIds = chosenHealthcareProfessionalIds(currentSubmission)

            if (finalFacilityId && !currentSubmission.hps_id) {
                createdHpId = chosenProfessionalIds.length > 0
                    ? await linkChosenHealthcareProfessionalsInTransaction(
                        transaction,
                        chosenProfessionalIds,
                        finalFacilityId
                    )
                    : await tryCreateHealthcareProfessionalForSubmissionInTransaction(
                        transaction,
                        currentSubmission,
                        finalFacilityId
                    )
            }

            // Update submission to be approved
            const updated = await transaction
                .updateTable('submissions')
                .set({
                    status: SUBMISSION_STATUS.APPROVED,
                    facilities_id: finalFacilityId,
                    hps_id: createdHpId ?? currentSubmission.hps_id,
                    updated_date: new Date().toISOString(),
                    retain_until: submissionRetainUntil(SUBMISSION_STATUS.APPROVED, currentSubmission.created_date)
                })
                .where('id', '=', submissionId)
                .returningAll()
                .executeTakeFirstOrThrow()

            // Map to GraphQL
            const oldGqlSubmission = submissionFromRow(currentSubmission)
            const newGqlSubmission = submissionFromRow(updated)

            // Audit log
            await createAuditLog(transaction, {
                actionType: gqlTypes.ActionType.Update,
                objectType: gqlTypes.ObjectType.Submission,
                updatedBy,
                oldValue: submissionAuditValue(oldGqlSubmission),
                newValue: submissionAuditValue(newGqlSubmission)
            })

            return newGqlSubmission
        })

        return { data: gqlSubmission, hasErrors: false }
    } catch (error) {
        if (error instanceof SubmissionApprovalValidationError || error instanceof CorrectionApprovalRejected) {
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: error.validationErrors
            }
        }

        const errorMessage = (error as Error).message

        if (errorMessage === 'SUBMISSION_ALREADY_APPROVED') {
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: [{ field: 'status', errorCode: ErrorCode.SUBMISSION_ALREADY_APPROVED, httpStatus: 400 }]
            }
        }

        if (errorMessage.includes('Submission not found')) {
            return {
                data: {} as gqlTypes.Submission,
                hasErrors: true,
                errors: [{ field: 'submissionId', errorCode: ErrorCode.NOT_FOUND, httpStatus: 404 }]
            }
        }

        logger.error(`Error approving submission ${submissionId}`, errorLogFields(error))
        return {
            data: {} as gqlTypes.Submission,
            hasErrors: true,
            errors: [{ field: 'status', errorCode: ErrorCode.SERVER_ERROR, httpStatus: 500 }]
        }
    }
}

/**
 * This deletes a Submission from the database. If the submission doesn't exist, it will return a validation error.
 * @param id The ID of the submission in the database to delete.
 */
export async function deleteSubmission(
    id: string,
    updatedBy: string
): Promise<Result<gqlTypes.DeleteResult>> {
    try {
        const validation = validateIdInput(id)

        if (validation.hasErrors) {
            logger.warn(`Validation Error: invalid id for deleteSubmission: ${id}`)
            return {
                data: { isSuccessful: false },
                hasErrors: true,
                errors: validation.errors
            }
        }

        await db.transaction().execute(async transaction => {
            // Step 1: Fetch existing submission
            const existing = await transaction
                .selectFrom('submissions')
                .selectAll()
                .where('id', '=', id)
                .executeTakeFirst()

            if (!existing) {
                throw new Error(`Submission not found: ${id}`)
            }

            // Step 2: Delete submission
            await transaction
                .deleteFrom('submissions')
                .where('id', '=', id)
                .execute()

            // Step 3: Audit log
            const oldGqlSubmission = submissionFromRow(existing)

            await createAuditLog(transaction, {
                actionType: gqlTypes.ActionType.Delete,
                objectType: gqlTypes.ObjectType.Submission,
                updatedBy,
                oldValue: submissionAuditValue(oldGqlSubmission)
            })
        })

        logger.info(`DB-DELETE: submission ${id} was deleted`)

        return {
            data: { isSuccessful: true },
            hasErrors: false
        }
    } catch (error) {
        const errorMessage = (error as Error).message

        if (errorMessage.includes('Submission not found')) {
            logger.warn(`deleteSubmission: submission not found: ${id}`)
            return {
                data: { isSuccessful: false },
                hasErrors: true,
                errors: [{
                    field: 'deleteSubmission',
                    errorCode: ErrorCode.INVALID_ID,
                    httpStatus: 404
                }]
            }
        }

        logger.error(`ERROR: Error deleting submission ${id}`, errorLogFields(error))
        return {
            data: { isSuccessful: false },
            hasErrors: true,
            errors: [{
                field: 'deleteSubmission',
                errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
                httpStatus: 500
            }]
        }
    }
}
