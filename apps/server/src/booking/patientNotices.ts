import { sql, type Transaction } from 'kysely'
import { asJsonb } from '../../utils/dbUtils.js'
import { db } from '../kyselyClient.js'
import { logger } from '../logger.js'
import type { Database } from '../typeDefs/kyselyTypes.js'
import type { BookingEmail } from './emailCopy.js'
import { sendBookingNotice, sendBookingSms } from './notifications.js'
import { smsAvailable } from './sms.js'
import { SES_SEND_TIMEOUT_MS } from '../email/sesClient.js'

/**
 * The outbox for a patient's status notices: confirmed, declined, cancelled by the clinic.
 *
 * A decline or a cancel erases the patient's answers in the status transaction, so the notice
 * is written in that same transaction and survives a failed send or a stop after the commit.
 * The API sends it right after the commit, a scheduled run retries what is still due, and a
 * sent notice is deleted. Every status change clears the booking's unsent notices in its own
 * transaction, so a late confirmation never follows a cancellation. Each row also names the
 * appointment status it reports, and a row whose appointment has moved on is dropped unsent.
 * While SMS is off, texts wait without using an attempt, and the daily purge still removes them.
 *
 * A row holds an email address or a phone number and the clinic's note, so it is deleted when
 * sent, when it gives up, and by the daily purge after PATIENT_NOTICE_RETENTION_HOURS.
 * Logs carry the booking id, the channel, and counts only.
 */

export const MAX_PATIENT_NOTICE_ATTEMPTS = 8
export const PATIENT_NOTICE_RETENTION_HOURS = 72
const MINUTE_MS = 60 * 1000
const MAX_BACKOFF_MS = 60 * MINUTE_MS
/** Rows one scheduled run sends at most. */
export const PATIENT_NOTICE_BATCH = 50

/**
 * Time a run keeps for one more notice: the longest send (an email that SES does not answer)
 * and its transaction. With less left, the rest wait for the next run instead of being cut off.
 */
export const PATIENT_NOTICE_SEND_BUDGET_MS = SES_SEND_TIMEOUT_MS + 5000

export type PatientNoticeMessage =
    | { channel: 'email', destination: string, email: Pick<BookingEmail, 'subject' | 'textBody' | 'htmlBody'> }
    | { channel: 'sms', destination: string, body: string }

type Executor = typeof db | Transaction<Database>

function noticeMessage(notice: PatientNoticeMessage): Record<string, string> {
    if (notice.channel === 'sms') {
        return { body: notice.body }
    }
    const { subject, textBody, htmlBody } = notice.email
    return { subject, textBody, htmlBody }
}

/**
 * Replaces the booking's unsent notices with these, in the status change's transaction.
 * Call it on every status change with the new appointment status, and an empty list when
 * that status sends none.
 */
export async function replacePatientNotices(
    transaction: Transaction<Database>,
    change: { bookingId: string, appointmentId: string, status: string },
    notices: PatientNoticeMessage[]
): Promise<void> {
    const { bookingId } = change
    await transaction.deleteFrom('booking_patient_notices')
        .where('booking_submission_id', '=', bookingId)
        .execute()
    for (const notice of notices) {
        await transaction.insertInto('booking_patient_notices')
            .values({
                booking_submission_id: bookingId,
                appointment_status: change.status,
                appointment_changed_at: eb => eb.selectFrom('booking_appointments')
                    .select('status_changed_at')
                    .where('id', '=', change.appointmentId),
                channel: notice.channel,
                destination: notice.destination,
                message: asJsonb(noticeMessage(notice))
            })
            .execute()
    }
}

/** Wait before try `attempts + 1`: 1, 2, 4 … minutes, at most an hour. */
export function patientNoticeBackoffMs(attempts: number): number {
    return Math.min(MINUTE_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS)
}

type NoticeRow = {
    id: string
    booking_submission_id: string
    appointment_status: string
    channel: 'email' | 'sms'
    destination: string
    message: unknown
    attempts: number
}

function messageRecord(value: unknown): Record<string, unknown> {
    const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : {}
}

function text(value: unknown): string {
    return typeof value === 'string' ? value : ''
}

async function sendRow(row: NoticeRow): Promise<boolean> {
    const message = messageRecord(row.message)
    if (row.channel === 'sms') {
        return sendBookingSms({ to: row.destination, bookingId: row.booking_submission_id, body: text(message.body) })
    }
    return sendBookingNotice({
        to: row.destination,
        bookingId: row.booking_submission_id,
        email: { subject: text(message.subject), textBody: text(message.textBody), htmlBody: text(message.htmlBody) }
    })
}

async function recordFailure(row: NoticeRow, now: Date, transaction: Transaction<Database>): Promise<'retry' | 'gaveUp'> {
    const attempts = row.attempts + 1
    if (attempts >= MAX_PATIENT_NOTICE_ATTEMPTS) {
        await transaction.deleteFrom('booking_patient_notices').where('id', '=', row.id).execute()
        logger.error('Patient notice given up', {
            bookingId: row.booking_submission_id,
            channel: row.channel,
            attempts
        })
        return 'gaveUp'
    }
    await transaction.updateTable('booking_patient_notices')
        .set({
            attempts,
            next_attempt_at: new Date(now.getTime() + patientNoticeBackoffMs(attempts)).toISOString()
        })
        .where('id', '=', row.id)
        .execute()
    return 'retry'
}

/**
 * True when the booking's appointment has not changed status since this notice was written.
 * The time is compared too, so a change and back (confirmed, pending payment, confirmed) counts.
 */
async function noticeIsCurrent(row: NoticeRow, transaction: Transaction<Database>): Promise<boolean> {
    const appointment = await transaction.selectFrom('booking_appointments as appointment')
        .innerJoin(
            'booking_patient_notices as notice',
            'notice.booking_submission_id',
            'appointment.booking_submission_id'
        )
        .select('appointment.id')
        .where('notice.id', '=', row.id)
        .whereRef('appointment.status', '=', 'notice.appointment_status')
        .where(sql<boolean>`appointment.status_changed_at is not distinct from notice.appointment_changed_at`)
        .executeTakeFirst()
    return appointment !== undefined
}

type RowOutcome = 'sent' | 'retry' | 'gaveUp' | 'stale' | 'skipped'

/**
 * Sends one due row while holding its lock, so a status change that replaces it waits for the
 * send to finish and its own notice follows this one. A row another run holds is skipped, and
 * one whose appointment has since changed status is deleted unsent.
 */
async function deliverRow(id: string, now: Date): Promise<RowOutcome> {
    return db.transaction().execute(async transaction => {
        const row = await transaction.selectFrom('booking_patient_notices')
            .select(['id', 'booking_submission_id', 'appointment_status', 'channel', 'destination', 'message', 'attempts'])
            .where('id', '=', id)
            .where('next_attempt_at', '<=', now.toISOString())
            .forUpdate()
            .skipLocked()
            .executeTakeFirst()
        if (row === undefined) {
            return 'skipped'
        }
        if (!await noticeIsCurrent(row, transaction)) {
            await transaction.deleteFrom('booking_patient_notices').where('id', '=', row.id).execute()
            logger.warn('Patient notice dropped: the appointment status changed', {
                bookingId: row.booking_submission_id,
                channel: row.channel
            })
            return 'stale'
        }
        if (await sendRow(row)) {
            await transaction.deleteFrom('booking_patient_notices').where('id', '=', row.id).execute()
            return 'sent'
        }
        return recordFailure(row, now, transaction)
    })
}

export type PatientNoticeRun = { sent: number, retrying: number, gaveUp: number, stale: number }

/**
 * Sends the notices that are due, oldest first: one booking's after its status change, or
 * every booking's from the scheduled run. A sent row is deleted; a failed one waits longer.
 * Texts are skipped while SMS is off, so turning it off stops them at once.
 */
export async function deliverPatientNotices(options: {
    bookingId?: string
    now?: Date
    limit?: number
    /** Milliseconds this run may still take, such as a Lambda's remaining time. */
    remainingMs?: () => number
} = {}): Promise<PatientNoticeRun> {
    const now = options.now ?? new Date()
    let query = db.selectFrom('booking_patient_notices')
        .select('id')
        .where('next_attempt_at', '<=', now.toISOString())
        .orderBy('created_date')
        .limit(options.limit ?? PATIENT_NOTICE_BATCH)
    if (options.bookingId !== undefined) {
        query = query.where('booking_submission_id', '=', options.bookingId)
    }
    if (!smsAvailable()) {
        query = query.where('channel', '!=', 'sms')
    }
    const run: PatientNoticeRun = { sent: 0, retrying: 0, gaveUp: 0, stale: 0 }
    for (const { id } of await query.execute()) {
        if (options.remainingMs !== undefined && options.remainingMs() < PATIENT_NOTICE_SEND_BUDGET_MS) {
            break
        }
        const outcome = await deliverRow(id, now)
        if (outcome === 'sent') {
            run.sent += 1
        } else if (outcome === 'retry') {
            run.retrying += 1
        } else if (outcome === 'gaveUp') {
            run.gaveUp += 1
        } else if (outcome === 'stale') {
            run.stale += 1
        }
    }
    return run
}

/** Deletes every notice older than PATIENT_NOTICE_RETENTION_HOURS, sent or not. */
export async function purgePatientNotices(options: {
    write: boolean
    now?: Date
}, executor: Executor = db): Promise<{ patientNoticesDeleted: number }> {
    const cutoff = new Date((options.now ?? new Date()).getTime() - PATIENT_NOTICE_RETENTION_HOURS * 60 * MINUTE_MS)
        .toISOString()
    if (!options.write) {
        const row = await executor.selectFrom('booking_patient_notices')
            .select(eb => eb.fn.countAll<string>().as('count'))
            .where('created_date', '<=', cutoff)
            .executeTakeFirstOrThrow()
        return { patientNoticesDeleted: Number(row.count) }
    }
    const result = await executor.deleteFrom('booking_patient_notices')
        .where('created_date', '<=', cutoff)
        .executeTakeFirst()
    return { patientNoticesDeleted: Number(result.numDeletedRows) }
}
