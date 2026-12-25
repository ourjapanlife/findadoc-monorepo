import type { BookingAccess } from './access.js'
import { lockClinicBookings } from './target.js'
import { OPEN_REQUEST_STATUSES } from './lifecycle.js'
import { sql } from 'kysely'
import { db } from '../kyselyClient.js'
import { envVariables } from '../../utils/environmentVariables.js'
import { toSmsE164 } from './smsPhone.js'

/**
 * SMS as well as email for the patient's messages.
 *
 * booking_sms says a clinic's patients may ask for SMS too. SMS is meant to be a
 * paid add-on, so canChangeSms is the one gate and billing hooks in there. Messages
 * go to every channel the patient gave. The phone answer is required on every
 * request; a patient who asks for SMS may leave the email empty, and must give a
 * number that can take a text (smsPhoneNumber).
 */

export const SMS_SOURCE = {
    PILOT: 'pilot',
    ADMIN: 'admin'
} as const

type Executor = Pick<typeof db, 'selectFrom'>

/**
 * True once SMS is turned on for the account (SMS_ENABLED). Until then no clinic offers SMS, even
 * with a booking_sms row, so a patient is never told a text is coming that cannot be sent.
 */
export function smsAvailable(): boolean {
    return envVariables.smsEnabled()
}

/** Who may turn SMS on or off: admins only, until there is a plan to check, and only once SMS can be sent. */
export function canChangeSms(access: BookingAccess): boolean {
    return access.isAdmin && smsAvailable()
}

/** The E.164 number to text, or undefined when it is not a mobile number SMS can reach. */
export function smsPhoneNumber(phoneAnswer: unknown): string | undefined {
    return typeof phoneAnswer === 'string' ? toSmsE164(phoneAnswer) ?? undefined : undefined
}

/**
 * Where to text the patient about this request: their number when they asked for SMS and
 * SMS can be sent now. A clinic that stops offering SMS still texts patients who asked for it.
 */
export function patientSmsTarget(smsOptIn: boolean, phoneAnswer: unknown): string | undefined {
    return smsAvailable() ? patientSmsDestination(smsOptIn, phoneAnswer) : undefined
}

/**
 * The patient's number for a queued status text, whether or not SMS can be sent now. The
 * outbox holds texts while SMS is off, so a pause does not lose a cancellation.
 */
export function patientSmsDestination(smsOptIn: boolean, phoneAnswer: unknown): string | undefined {
    return smsOptIn ? smsPhoneNumber(phoneAnswer) : undefined
}

/** Open requests one phone number may hold at one clinic with SMS, like the email cap. */
export const MAX_OPEN_SMS_REQUESTS_PER_PHONE = 3

/**
 * SMS bookings started across every clinic, per hour and per day, counted as codes sent: every
 * SMS request begins with one (booking/smsVerification.ts). Each costs texts we pay for, and a
 * burst is what SMS pumping looks like, so the API stops sending codes until it calms down.
 * The SNS monthly spend limit is the last stop.
 */
export const SMS_REQUESTS_PER_HOUR = 30
export const SMS_REQUESTS_PER_DAY = 200

/** Open SMS requests at one clinic for this E.164 number. An SMS request stores its phone in E.164. */
export async function countOpenSmsRequestsForPhone(
    facilityId: string,
    e164: string,
    executor: Executor = db
): Promise<number> {
    const row = await executor.selectFrom('booking_appointments as appointment')
        .innerJoin('booking_submissions as booking', 'booking.id', 'appointment.booking_submission_id')
        .select(eb => eb.fn.countAll<string>().as('count'))
        .where('appointment.facility_id', '=', facilityId)
        .where('appointment.status', 'in', OPEN_REQUEST_STATUSES)
        .where('appointment.ends_at', '>', new Date().toISOString())
        .where('booking.sms_opt_in', '=', true)
        .where(sql<string>`booking.answers->>'phone'`, '=', e164)
        .executeTakeFirstOrThrow()
    return Number(row.count)
}

/** Lock key for the SMS budget, so two code requests cannot both take the last place. */
export const SMS_BUDGET_LOCK_KEY = 'booking-sms-budget'

/** True when the last hour or day already holds as many codes sent as SMS_REQUESTS_PER_* allow. */
export async function smsRequestBudgetSpent(
    executor: Executor = db,
    now = new Date(),
    limits = { hour: SMS_REQUESTS_PER_HOUR, day: SMS_REQUESTS_PER_DAY }
): Promise<boolean> {
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000).toISOString()
    const row = await executor.selectFrom('booking_sms_verifications')
        .select([
            eb => eb.fn.countAll<string>().as('day'),
            sql<string>`count(*) filter (where created_date > ${hourAgo})`.as('hour')
        ])
        .where('created_date', '>', dayAgo)
        .executeTakeFirstOrThrow()
    return Number(row.day) >= limits.day || Number(row.hour) >= limits.hour
}

export async function offersSms(facilityId: string | null, executor: Executor = db): Promise<boolean> {
    if (facilityId === null || !smsAvailable()) {
        return false
    }
    const row = await executor.selectFrom('booking_sms')
        .select('facility_id')
        .where('facility_id', '=', facilityId)
        .executeTakeFirst()
    return row !== undefined
}

/**
 * Turns SMS on or off. Callers check canChangeSms first. It holds the clinic's booking
 * lock, so a submit that reads offersSms in its transaction sees the change before or after.
 */
export async function setSms(facilityId: string, enabled: boolean): Promise<void> {
    await db.transaction().execute(async transaction => {
        await lockClinicBookings(transaction, facilityId)
        if (!enabled) {
            await transaction.deleteFrom('booking_sms').where('facility_id', '=', facilityId).execute()
            return
        }
        await transaction.insertInto('booking_sms')
            .values({ facility_id: facilityId, source: SMS_SOURCE.ADMIN })
            .onConflict(conflict => conflict.column('facility_id').doNothing())
            .execute()
    })
}
