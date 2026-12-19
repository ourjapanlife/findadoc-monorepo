import * as gqlTypes from '@findadoc/graphql'
import { db } from '../kyselyClient.js'
import { ErrorCode, type Result } from '../result.js'
import { logger, errorLogFields } from '../logger.js'
import { createAuditLog } from './auditLogServiceSupabase.js'
import { validateArchiveId, validateArchiveInput } from '../validation/validateArchive.js'
import { facilityWithProfessionalIds } from './mappersEntityService.js'
import type { FacilityParent } from '../typeDefs/resolverParents.js'

// Moderators hide a facility that is not ready for the public, such as a clinic testing booking.
// Hidden is not archived: public directory reads leave a hidden facility out, but booking does
// not read hidden_at, so the clinic's booking link and clinic site keep working.

/** An expected refusal inside the hide transaction. The transaction rolls back and the code goes back. */
class HideRefused extends Error {
    constructor(readonly errorCode: ErrorCode, readonly httpStatus: number) {
        super(errorCode)
    }
}

type HideChange = { hide: true, reason: string } | { hide: false }

function hiddenColumns(change: HideChange, updatedBy: string) {
    return change.hide
        ? { hidden_at: new Date().toISOString(), hidden_reason: change.reason, hidden_by: updatedBy }
        : { hidden_at: null, hidden_reason: null, hidden_by: null }
}

/**
 * Hides or lists one facility. The write is a compare-and-set on hidden_at, so two moderators
 * cannot both hide it, and the audit log records the row this update changed.
 */
async function setFacilityHidden(id: string, change: HideChange, updatedBy: string): Promise<FacilityParent> {
    return db.transaction().execute(async transaction => {
        const existing = await transaction.selectFrom('facilities')
            .selectAll()
            .where('id', '=', id)
            .forUpdate()
            .executeTakeFirst()

        if (existing === undefined) {
            throw new HideRefused(ErrorCode.NOT_FOUND, 404)
        }

        // Archived and hidden do not combine (facilities_archived_or_hidden). An archived
        // facility is already out of the directory and takes no bookings. Archiving a hidden
        // facility unhides it (archiveService).
        if (change.hide && existing.archived_at !== null) {
            throw new HideRefused(ErrorCode.ALREADY_ARCHIVED, 409)
        }

        const updated = await transaction.updateTable('facilities')
            .set({ ...hiddenColumns(change, updatedBy), updated_date: new Date().toISOString() })
            .where('id', '=', id)
            .where('hidden_at', change.hide ? 'is' : 'is not', null)
            .returningAll()
            .executeTakeFirst()

        if (updated === undefined) {
            throw change.hide
                ? new HideRefused(ErrorCode.ALREADY_HIDDEN, 409)
                : new HideRefused(ErrorCode.NOT_HIDDEN, 409)
        }

        const links = await transaction.selectFrom('hps_facilities')
            .select('hps_id')
            .where('facilities_id', '=', id)
            .execute()
        const professionalIds = links.map(link => link.hps_id)
        const result = facilityWithProfessionalIds(updated, professionalIds)

        await createAuditLog(transaction, {
            actionType: gqlTypes.ActionType.Update,
            objectType: gqlTypes.ObjectType.Facility,
            updatedBy,
            oldValue: facilityWithProfessionalIds(existing, professionalIds),
            newValue: result
        })

        return result
    })
}

async function runHide(
    field: string,
    id: string,
    write: () => Promise<FacilityParent>
): Promise<Result<FacilityParent>> {
    try {
        const data = await write()

        logger.info(`${field}: ${id} done`)
        return { data, hasErrors: false }
    } catch (error) {
        if (error instanceof HideRefused) {
            logger.warn(`${field}: ${id} refused`, { errorCode: error.errorCode })
            return {
                data: {} as FacilityParent,
                hasErrors: true,
                errors: [{ field, errorCode: error.errorCode, httpStatus: error.httpStatus }]
            }
        }

        logger.error(`${field}: ${id} failed`, errorLogFields(error))
        return {
            data: {} as FacilityParent,
            hasErrors: true,
            errors: [{ field, errorCode: ErrorCode.INTERNAL_SERVER_ERROR, httpStatus: 500 }]
        }
    }
}

/**
 * Hides a facility from the public directory with the moderator's reason. It keeps taking
 * bookings, and unhideFacility lists it again. The reason has the archive reason's limits and is
 * not logged.
 */
export async function hideFacility(id: string, reason: string, updatedBy: string): Promise<Result<FacilityParent>> {
    const validation = validateArchiveInput(id, reason)

    if (validation.hasErrors) {
        return { data: {} as FacilityParent, hasErrors: true, errors: validation.errors }
    }

    return runHide('hideFacility', id, () => setFacilityHidden(id, { hide: true, reason: reason.trim() }, updatedBy))
}

/** Lists a hidden facility again and clears its hidden reason. */
export async function unhideFacility(id: string, updatedBy: string): Promise<Result<FacilityParent>> {
    const validation = validateArchiveId(id)

    if (validation.hasErrors) {
        return { data: {} as FacilityParent, hasErrors: true, errors: validation.errors }
    }

    return runHide('unhideFacility', id, () => setFacilityHidden(id, { hide: false }, updatedBy))
}
