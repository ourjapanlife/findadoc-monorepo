import type { BookingAccess } from './access.js'
import { lockClinicBookings } from './target.js'
import { db } from '../kyselyClient.js'
import { envVariables } from '../../utils/environmentVariables.js'
import { toSmsE164 } from '../../utils/stringUtils.js'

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
    return smsOptIn && smsAvailable() ? smsPhoneNumber(phoneAnswer) : undefined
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
