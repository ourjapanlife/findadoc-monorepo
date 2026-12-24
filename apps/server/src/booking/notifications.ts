import { sendTransactionalEmail } from '../email/sesClient.js'
import { sendTransactionalSms } from '../sms/snsSmsClient.js'
import type { BookingEmail } from './emailCopy.js'
import { db } from '../kyselyClient.js'
import { logger, errorLogFields } from '../logger.js'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function emailFromUnknown(value: unknown): string | undefined {
    if (typeof value !== 'string') {
        return undefined
    }
    const email = value.trim()
    return email !== '' && EMAIL_PATTERN.test(email) ? email : undefined
}

/**
 * Clinic inboxes for booking notices: the clinic's members only.
 *
 * Directory contacts never opted in, so a clinic with no members gets no
 * notice. The request still shows in the dashboard and in moderation.
 */
export async function clinicNotifyAddresses(target: {
    facilityId: string | null
    clinicSiteId: string | null
}): Promise<string[]> {
    if (target.facilityId === null) {
        return []
    }
    const members = await db.selectFrom('clinic_memberships')
        .select('invited_email')
        .where('facility_id', '=', target.facilityId)
        .where('invited_email', 'is not', null)
        .execute()
    const memberEmails = members
        .map(row => emailFromUnknown(row.invited_email))
        .filter((email): email is string => email !== undefined)
    return [...new Set(memberEmails)]
}

/** Sends one notice. Returns false and logs instead of throwing. */
export async function sendBookingNotice(input: {
    to: string
    bookingId: string
    email: BookingEmail
}): Promise<boolean> {
    try {
        await sendTransactionalEmail({
            to: input.to,
            bookingId: input.bookingId,
            subject: input.email.subject,
            textBody: input.email.textBody,
            htmlBody: input.email.htmlBody,
            ...(input.email.inlineAttachments === undefined
                ? {}
                : { inlineAttachments: input.email.inlineAttachments })
        })
        return true
    } catch (error) {
        logger.error(`Booking notice failed for ${input.bookingId}`, errorLogFields(error))
        return false
    }
}

/** Sends one patient text to an E.164 number. Returns false and logs instead of throwing. */
export async function sendBookingSms(input: { to: string, bookingId: string, body: string }): Promise<boolean> {
    try {
        await sendTransactionalSms(input)
        return true
    } catch (error) {
        logger.error(`Booking SMS failed for ${input.bookingId}`, errorLogFields(error))
        return false
    }
}

/** Every clinic inbox except the patient's own address. The email is Japanese and English. Logs, never throws. */
export async function noticeClinic(input: {
    target: { facilityId: string | null, clinicSiteId: string | null }
    bookingId: string
    patientEmail?: string
    email: BookingEmail
}): Promise<void> {
    const patient = input.patientEmail?.toLowerCase()
    let members: string[]
    try {
        members = await clinicNotifyAddresses(input.target)
    } catch (error) {
        logger.error(`Clinic notice addresses failed for ${input.bookingId}`, errorLogFields(error))
        return
    }
    const addresses = members.filter(address => address.toLowerCase() !== patient)
    for (const address of addresses) {
        await sendBookingNotice({ to: address, bookingId: input.bookingId, email: input.email })
    }
}
