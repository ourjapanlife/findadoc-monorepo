import * as gqlTypes from '@findadoc/graphql'
import { sql, type RawBuilder, type Transaction } from 'kysely'
import { db } from '../kyselyClient.js'
import { ErrorCode, type Result } from '../result.js'
import { logger, errorLogFields } from '../logger.js'
import { createAuditLog } from './auditLogServiceSupabase.js'
import { SLOT_HOLDING_STATUSES } from '../booking/lifecycle.js'
import { validateArchiveId } from '../validation/validateArchive.js'
import type { Database } from '../typeDefs/kyselyTypes.js'

// Permanent deletion of a healthcare professional, for a person's request to erase their data (APPI Art. 35).
// Archive hides a record and keeps it; this removes it. Only admins may do it (Scope['purge:healthcareprofessionals']).
//
// What goes, in one transaction:
// - the hps row, and by ON DELETE CASCADE its facility links, affiliations, schedules, closures,
//   professional account, change requests, and every submission that names it in hps_id;
// - the clinic site doctor rows linked to it, which hold the name a second time;
// - the person fields of any other submission that lists it among the chosen professionals. That
//   submission stays, because it is also the record of a clinic and maybe of other professionals;
// - the name and details in earlier audit log values of the professional and of every submission that
//   names it by id, now or in its history, including submissions deleted before.
// What stays: bookings and appointments, which drop the practitioner (ON DELETE SET NULL), and one
// new audit row that says who deleted which id, with no name in it.

/** An expected refusal inside the transaction. The transaction rolls back and the code goes back. */
class DeletionRefused extends Error {
    constructor(readonly errorCode: ErrorCode, readonly httpStatus: number, readonly count?: number) {
        super(errorCode)
    }
}

function failed(errorCode: ErrorCode, httpStatus: number, count?: number): Result<gqlTypes.DeleteResult> {
    return {
        data: { isSuccessful: false },
        hasErrors: true,
        errors: [{
            field: 'deleteHealthcareProfessional',
            errorCode,
            httpStatus,
            ...(count === undefined ? {} : { count })
        }]
    }
}

/** Slot-holding visits with this professional that have not ended. Their patients hear from the clinic first. */
async function countUpcomingAppointments(transaction: Transaction<Database>, hpId: string): Promise<number> {
    const row = await transaction.selectFrom('booking_appointments')
        .select(eb => eb.fn.countAll<string>().as('count'))
        .where('practitioner_id', '=', hpId)
        .where('status', 'in', SLOT_HOLDING_STATUSES)
        .where('ends_at', '>', new Date().toISOString())
        .executeTakeFirst()

    return Number(row?.count ?? 0)
}

/**
 * Replaces the stored values of earlier audit rows about these objects with their id alone. The rows
 * keep who changed what and when; the name, notes, and other details are gone.
 */
async function redactAuditValues(
    transaction: Transaction<Database>,
    objectType: gqlTypes.ObjectType,
    ids: string[]
): Promise<void> {
    if (ids.length === 0) {
        return
    }

    const idList = sql.join(ids.map(id => sql`${id}`))

    await transaction.updateTable('audit_logs')
        .set({
            old_value: sql<string>`CASE WHEN old_value IS NULL THEN NULL
                ELSE jsonb_build_object('id', old_value::jsonb->>'id', 'redacted', true) END`,
            new_value: sql<string>`CASE WHEN new_value IS NULL THEN NULL
                ELSE jsonb_build_object('id', new_value::jsonb->>'id', 'redacted', true) END`
        })
        .where('object_type', '=', objectType)
        .where(eb => eb.or([
            eb(sql`old_value::jsonb->>'id'`, 'in', sql`(${idList})`),
            eb(sql`new_value::jsonb->>'id'`, 'in', sql`(${idList})`)
        ]))
        .execute()
}

/** True when a stored list of professional ids holds this one. The ids may be stored in either case. */
function listsProfessional(ids: RawBuilder<unknown>, hpId: string): RawBuilder<boolean> {
    return sql<boolean>`COALESCE(lower((${ids})::text) LIKE ${`%"${hpId}"%`}, false)`
}

/**
 * Clears a professional from submissions that chose it next to another one (hps_id holds only the
 * first). The name, draft, and notes go too: nothing says which of the professionals they describe.
 */
async function clearFromOtherSubmissions(transaction: Transaction<Database>, hpId: string): Promise<string[]> {
    const chosenIds = sql`facility_partial->'healthcareProfessionalIds'`
    const rows = await transaction.updateTable('submissions')
        .set({
            facility_partial: sql`jsonb_set(facility_partial, '{healthcareProfessionalIds}', (
                SELECT COALESCE(jsonb_agg(chosen), '[]'::jsonb)
                FROM jsonb_array_elements_text(${chosenIds}) AS chosen
                WHERE lower(chosen) <> ${hpId}
            ))`,
            healthcare_professional_name: null,
            healthcare_professionals_partial: null,
            notes: null
        })
        .where(listsProfessional(chosenIds, hpId))
        .returning('id')
        .execute()

    return rows.map(row => row.id)
}

/** Submissions whose audit history names this professional by id, whether or not the submission still exists. */
async function submissionIdsInAuditHistory(transaction: Transaction<Database>, hpId: string): Promise<string[]> {
    const names = (column: 'old_value' | 'new_value') => sql<boolean>`(
        COALESCE(lower(${sql.ref(column)}::jsonb->>'healthcareProfessionalId') = ${hpId}, false)
        OR ${listsProfessional(sql`${sql.ref(column)}::jsonb->'facility'->'healthcareProfessionalIds'`, hpId)}
    )`
    const rows = await transaction.selectFrom('audit_logs')
        .select(sql<string | null>`COALESCE(new_value::jsonb->>'id', old_value::jsonb->>'id')`.as('submission_id'))
        .distinct()
        .where('object_type', '=', gqlTypes.ObjectType.Submission)
        .where(eb => eb.or([names('old_value'), names('new_value')]))
        .execute()

    return rows.map(row => row.submission_id).filter(submissionId => submissionId !== null)
}

async function deleteProfessionalRows(requestedId: string, deletedBy: string): Promise<void> {
    await db.transaction().execute(async transaction => {
        const existing = await transaction.selectFrom('hps')
            .select('id')
            .where('id', '=', requestedId)
            .forUpdate()
            .executeTakeFirst()

        if (existing === undefined) {
            throw new DeletionRefused(ErrorCode.NOT_FOUND, 404)
        }

        // The stored lowercase id. A request may use uppercase, which would match no JSON text below.
        const { id } = existing
        const upcoming = await countUpcomingAppointments(transaction, id)

        if (upcoming > 0) {
            throw new DeletionRefused(ErrorCode.PROFESSIONAL_HAS_UPCOMING_BOOKINGS, 409, upcoming)
        }

        const submissionIds = (await transaction.selectFrom('submissions')
            .select('id')
            .where('hps_id', '=', id)
            .execute()).map(row => row.id)

        await transaction.deleteFrom('clinic_site_doctors').where('hp_id', '=', id).execute()
        const historyIds = await submissionIdsInAuditHistory(transaction, id)
        // Cascades to the facility links, affiliations, schedules, account, change requests, and submissions.
        await transaction.deleteFrom('hps').where('id', '=', id).execute()
        const clearedIds = await clearFromOtherSubmissions(transaction, id)

        await redactAuditValues(transaction, gqlTypes.ObjectType.HealthcareProfessional, [id])
        await redactAuditValues(transaction, gqlTypes.ObjectType.Submission, [
            ...new Set([...submissionIds, ...clearedIds, ...historyIds])
        ])

        await createAuditLog(transaction, {
            actionType: gqlTypes.ActionType.Delete,
            objectType: gqlTypes.ObjectType.HealthcareProfessional,
            updatedBy: deletedBy,
            oldValue: { id, permanentlyDeleted: true, submissionsDeleted: submissionIds.length }
        })
    })
}

/**
 * Permanently deletes a healthcare professional and every copy of their details that the database
 * keeps. It cannot be undone. Refused while they have an upcoming booking.
 */
export async function deleteHealthcareProfessional(
    id: string,
    deletedBy: string
): Promise<Result<gqlTypes.DeleteResult>> {
    const validation = validateArchiveId(id)

    if (validation.hasErrors) {
        return { data: { isSuccessful: false }, hasErrors: true, errors: validation.errors }
    }

    try {
        await deleteProfessionalRows(id, deletedBy)
        logger.info(`deleteHealthcareProfessional: ${id} done`)
        return { data: { isSuccessful: true }, hasErrors: false }
    } catch (error) {
        if (error instanceof DeletionRefused) {
            logger.warn(`deleteHealthcareProfessional: ${id} refused`, { errorCode: error.errorCode })
            return failed(error.errorCode, error.httpStatus, error.count)
        }

        logger.error(`deleteHealthcareProfessional: ${id} failed`, errorLogFields(error))
        return failed(ErrorCode.INTERNAL_SERVER_ERROR, 500)
    }
}
