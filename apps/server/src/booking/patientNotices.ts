import type { Transaction } from 'kysely'
import { asJsonb } from '../../utils/dbUtils.js'
import { db } from '../kyselyClient.js'
import { logger } from '../logger.js'
import type { Database } from '../typeDefs/kyselyTypes.js'
import type { BookingEmail } from './emailCopy.js'
import { sendBookingNotice, sendBookingSms } from './notifications.js'
import { smsAvailable } from './sms.js'

/**
 * The outbox for a patient's status notices: confirmed, declined, cancelled by the clinic.
 *
 * A decline or a cancel erases the patient's answers in the status transaction, so the notice
 * is written in that same transaction and survives a failed send or a stop after the commit.
 * The API sends it right after the commit, a scheduled run retries what is still due, and a
 * sent notice is deleted. Every status change clears the booking's unsent notices in its own
 * transaction, so a late confirmation never follows a cancellation. While SMS is off, texts
 * wait without using an attempt, and the daily purge still removes them.
 *
 * A row holds an email address or a phone number and the clinic's note, so it is deleted when
 * sent, when it gives up, and by the daily purge after PATIENT_NOTICE_RETENTION_HOURS.
 * Logs carry the booking id, the channel, and counts only.
 */

export const MAX_PATIENT_NOTICE_ATTEMPTS = 8
export const PATIENT_NOTICE_RETENTION_HOURS = 72
/** A run owns a claimed row this long, then another run may take it. */
const CLAIM_MS = 2 * 60 * 1000
const MINUTE_MS = 60 * 1000
const MAX_BACKOFF_MS = 60 * MINUTE_MS
/** Rows one scheduled run sends at most. */
export const PATIENT_NOTICE_BATCH = 50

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
 * Call it on every status change, with an empty list when the new status sends none.
 */
export async function replacePatientNotices(
    transaction: Transaction<Database>,
    bookingId: string,
    notices: PatientNoticeMessage[]
): Promise<void> {
    await transaction.deleteFrom('booking_patient_notices')
        .where('booking_submission_id', '=', bookingId)
        .execute()
    for (const notice of notices) {
        await transaction.insertInto('booking_patient_notices')
            .values({
                booking_submission_id: bookingId,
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

/** Takes the row for this run, or returns undefined when another run holds it or it is not due. */
async function claim(id: string, now: Date): Promise<NoticeRow | undefined> {
    const nowIso = now.toISOString()
    return db.updateTable('booking_patient_notices')
        .set({ claimed_until: new Date(now.getTime() + CLAIM_MS).toISOString() })
        .where('id', '=', id)
        .where('next_attempt_at', '<=', nowIso)
        .where(eb => eb.or([eb('claimed_until', 'is', null), eb('claimed_until', '<', nowIso)]))
        .returning(['id', 'booking_submission_id', 'channel', 'destination', 'message', 'attempts'])
        .executeTakeFirst()
}

async function recordFailure(row: NoticeRow, now: Date): Promise<'retry' | 'gaveUp'> {
    const attempts = row.attempts + 1
    if (attempts >= MAX_PATIENT_NOTICE_ATTEMPTS) {
        await db.deleteFrom('booking_patient_notices').where('id', '=', row.id).execute()
        logger.error('Patient notice given up', {
            bookingId: row.booking_submission_id,
            channel: row.channel,
            attempts
        })
        return 'gaveUp'
    }
    await db.updateTable('booking_patient_notices')
        .set({
            attempts,
            next_attempt_at: new Date(now.getTime() + patientNoticeBackoffMs(attempts)).toISOString(),
            claimed_until: null
        })
        .where('id', '=', row.id)
        .execute()
    return 'retry'
}

export type PatientNoticeRun = { sent: number, retrying: number, gaveUp: number }

/**
 * Sends the notices that are due, oldest first: one booking's after its status change, or
 * every booking's from the scheduled run. A sent row is deleted; a failed one waits longer.
 * Texts are skipped while SMS is off, so turning it off stops them at once.
 */
export async function deliverPatientNotices(options: {
    bookingId?: string
    now?: Date
    limit?: number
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
    const run: PatientNoticeRun = { sent: 0, retrying: 0, gaveUp: 0 }
    for (const { id } of await query.execute()) {
        const row = await claim(id, now)
        if (row === undefined) {
            continue
        }
        if (await sendRow(row)) {
            await db.deleteFrom('booking_patient_notices').where('id', '=', row.id).execute()
            run.sent += 1
        } else if (await recordFailure(row, now) === 'retry') {
            run.retrying += 1
        } else {
            run.gaveUp += 1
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
