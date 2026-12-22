import {
    ListingChangeRequestStatus,
    type DecideListingChangeRequestInput,
    type ListingChangeRequest,
    type LocalizedNameInput,
    type PhysicalAddressInput
} from '@findadoc/graphql'
import { sql, type Selectable } from 'kysely'
import { db } from '../kyselyClient.js'
import { logger } from '../logger.js'
import { ErrorCode, type Result } from '../result.js'
import { storedContactInput, updateFacility } from '../services/facilityService.js'
import { updateHealthcareProfessional } from '../services/healthcareProfessionalService.js'
import type { ListingChangeRequestsTable } from '../typeDefs/kyselyTypes.js'
import { UUID_REGEX } from '../validation/validateFacility.js'
import { boundedText, DECISION_NOTE_MAX } from './claimRules.js'

/**
 * Owner and doctor edits that wait for a moderator: a clinic's names, address, and pin, and a
 * doctor's names (docs/listing-claims.md). Approval writes them through the same services the
 * moderation form uses, so the city, name, and pin rules and the audit trail apply.
 */

const LIST_LIMIT = 200

export const CHANGE_STATUS = {
    PENDING: 'pending',
    APPROVED: 'approved',
    REJECTED: 'rejected',
    WITHDRAWN: 'withdrawn'
} as const

export type FacilityChanges = {
    nameEn?: string
    nameJa?: string
    address?: PhysicalAddressInput
    googleMapsUrl?: string
    note?: string
}

export type ProfessionalChanges = {
    names: LocalizedNameInput[]
    note?: string
}

type ChangeRow = Selectable<ListingChangeRequestsTable>

function refused<T>(field: string, errorCode: ErrorCode, httpStatus: number): Result<T> {
    return { data: undefined as never, hasErrors: true, errors: [{ field, errorCode, httpStatus }] }
}

function statusToGql(status: string): ListingChangeRequestStatus {
    const upper = status.toUpperCase()
    return (Object.values(ListingChangeRequestStatus) as string[]).includes(upper)
        ? upper as ListingChangeRequestStatus
        : ListingChangeRequestStatus.Withdrawn
}

export function changeRequestFromRow(row: ChangeRow): ListingChangeRequest {
    return {
        id: row.id,
        facilityId: row.facility_id,
        professionalId: row.hps_id,
        changes: JSON.stringify(row.changes),
        status: statusToGql(row.status),
        decidedAt: row.decided_at,
        decisionNote: row.decision_note,
        createdDate: row.created_date
    }
}

function isUniqueViolation(error: unknown): boolean {
    return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505'
}

/** Stores one pending request. A second open one for the same target is CHANGE_REQUEST_PENDING. */
export async function createChangeRequest(input: {
    facilityId?: string
    professionalId?: string
    changes: FacilityChanges | ProfessionalChanges
    requestedBy: string
}): Promise<Result<ListingChangeRequest>> {
    try {
        const row = await db.insertInto('listing_change_requests')
            .values({
                facility_id: input.facilityId ?? null,
                hps_id: input.professionalId ?? null,
                changes: JSON.stringify(input.changes),
                requested_by: input.requestedBy
            })
            .returningAll()
            .executeTakeFirstOrThrow()
        logger.info(`DB-CREATE: listing change request ${row.id}`)
        return { data: changeRequestFromRow(row), hasErrors: false }
    } catch (error) {
        if (isUniqueViolation(error)) {
            return refused('changes', ErrorCode.CHANGE_REQUEST_PENDING, 409)
        }
        throw error
    }
}

export async function pendingChangeFor(target: { facilityId?: string, professionalId?: string }):
Promise<ListingChangeRequest | null> {
    let query = db.selectFrom('listing_change_requests').selectAll().where('status', '=', CHANGE_STATUS.PENDING)
    query = target.facilityId === undefined
        ? query.where('hps_id', '=', target.professionalId ?? '')
        : query.where('facility_id', '=', target.facilityId)
    const row = await query.executeTakeFirst()
    return row === undefined ? null : changeRequestFromRow(row)
}

/** Withdraws the caller's own pending request. */
export async function withdrawChangeRequest(requestId: string, sub: string): Promise<Result<ListingChangeRequest>> {
    if (!UUID_REGEX.test(requestId)) {
        return refused('requestId', ErrorCode.NOT_FOUND, 404)
    }
    const row = await db.updateTable('listing_change_requests')
        .set({ status: CHANGE_STATUS.WITHDRAWN })
        .where('id', '=', requestId)
        .where('requested_by', '=', sub)
        .where('status', '=', CHANGE_STATUS.PENDING)
        .returningAll()
        .executeTakeFirst()
    return row === undefined
        ? refused('requestId', ErrorCode.NOT_FOUND, 404)
        : { data: changeRequestFromRow(row), hasErrors: false }
}

export async function listChangeRequests(status: ListingChangeRequestStatus): Promise<ListingChangeRequest[]> {
    const rows = await db.selectFrom('listing_change_requests')
        .selectAll()
        .where('status', '=', status.toLowerCase())
        .orderBy('created_date')
        .limit(LIST_LIMIT)
        .execute()
    return rows.map(changeRequestFromRow)
}

function changesRecord(row: ChangeRow): Record<string, unknown> {
    return typeof row.changes === 'object' && row.changes !== null ? row.changes : {}
}

/** Writes an approved clinic change through updateFacility. */
async function applyFacilityChange(row: ChangeRow, cityId: string | null | undefined, decidedBy: string):
Promise<Result<unknown>> {
    const changes = changesRecord(row) as FacilityChanges
    const facility = await db.selectFrom('facilities')
        .select('contact')
        .where('id', '=', row.facility_id ?? '')
        .executeTakeFirst()
    const stored = storedContactInput(facility?.contact)
    if (facility === undefined || stored === null) {
        return refused('facilityId', ErrorCode.NOT_FOUND, 404)
    }
    if (changes.address !== undefined && (typeof cityId !== 'string' || cityId === '')) {
        return refused('cityId', ErrorCode.CORRECTION_CITY_REQUIRED, 400)
    }
    return updateFacility(row.facility_id ?? '', {
        ...(changes.nameEn === undefined ? {} : { nameEn: changes.nameEn }),
        ...(changes.nameJa === undefined ? {} : { nameJa: changes.nameJa }),
        ...(changes.address === undefined ? {} : {
            contact: {
                phone: stored.phone,
                address: changes.address,
                ...(changes.googleMapsUrl === undefined ? {} : { googleMapsUrl: changes.googleMapsUrl })
            },
            cityId
        })
    }, decidedBy)
}

async function applyProfessionalChange(row: ChangeRow, decidedBy: string): Promise<Result<unknown>> {
    const changes = changesRecord(row) as Partial<ProfessionalChanges>
    if (!Array.isArray(changes.names)) {
        return refused('changes', ErrorCode.CHANGE_REQUEST_EMPTY, 400)
    }
    return updateHealthcareProfessional(row.hps_id ?? '', { names: changes.names }, decidedBy)
}

/**
 * Approves or rejects a pending request. The status moves first (a compare-and-set on pending),
 * so two moderators cannot both apply it. A refused write puts it back to pending.
 */
export async function decideChangeRequest(
    input: DecideListingChangeRequestInput,
    decidedBy: string
): Promise<Result<ListingChangeRequest>> {
    if (!UUID_REGEX.test(input.requestId)) {
        return refused('requestId', ErrorCode.NOT_FOUND, 404)
    }
    const note = boundedText(input.note, DECISION_NOTE_MAX)
    if (!input.approve && note === null) {
        return refused('note', ErrorCode.DECISION_NOTE_REQUIRED, 400)
    }
    const row = await db.updateTable('listing_change_requests')
        .set({
            status: input.approve ? CHANGE_STATUS.APPROVED : CHANGE_STATUS.REJECTED,
            decided_by: decidedBy,
            decided_at: sql`now()`,
            decision_note: note
        })
        .where('id', '=', input.requestId)
        .where('status', '=', CHANGE_STATUS.PENDING)
        .returningAll()
        .executeTakeFirst()
    if (row === undefined) {
        return refused('requestId', ErrorCode.SUBMISSION_STATUS_CHANGED, 409)
    }
    if (!input.approve) {
        return { data: changeRequestFromRow(row), hasErrors: false }
    }

    const applied = row.facility_id === null
        ? await applyProfessionalChange(row, decidedBy)
        : await applyFacilityChange(row, input.cityId, decidedBy)
    if (applied.hasErrors) {
        await db.updateTable('listing_change_requests')
            .set({ status: CHANGE_STATUS.PENDING, decided_by: null, decided_at: null, decision_note: null })
            .where('id', '=', row.id)
            .execute()
        return applied as Result<never>
    }
    logger.info(`DB-UPDATE: listing change request ${row.id} approved`)
    return { data: changeRequestFromRow(row), hasErrors: false }
}
