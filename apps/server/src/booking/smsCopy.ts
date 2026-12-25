import {
    formatJapanTime,
    PATIENT_COPY,
    readerLocale,
    type PatientCopy,
    type PatientNoticeStatus
} from './emailCopy.js'
import type { PaymentMethod } from './formDefinitions.js'
import { PAYMENT_COPY } from './paymentEmailCopy.js'

/**
 * Patient text messages, in the locale the patient booked in.
 *
 * Each is the email's subject and visit time in a few lines, so it reuses the email copy and
 * needs no new translation. Like the email, it carries no patient answer. The receipt carries
 * the private manage link, which a patient who gave no email has no other way to get.
 */

function smsLines(lines: Array<string | null>): string {
    return lines.filter((line): line is string => line !== null && line.trim() !== '').join('\n')
}

function visitTime(copy: PatientCopy, locale: ReturnType<typeof readerLocale>, startsAt: Date): string {
    return formatJapanTime(startsAt, locale, copy.japanTime)
}

/** The receipt: clinic, "We received your request", the time, and the manage link. */
export function patientRequestSms(input: {
    locale: string | null
    clinicName: string
    startsAt: Date
    manageUrl: string
}): string {
    const locale = readerLocale(input.locale)
    const copy = PATIENT_COPY[locale]
    return smsLines([
        input.clinicName,
        copy.receivedSubject,
        visitTime(copy, locale, input.startsAt),
        copy.manageLink,
        input.manageUrl
    ])
}

/**
 * The receipt for a visit that waits for payment: the pending subject, the time, the chosen
 * method's label, and the manage link, where the payment instructions are.
 */
export function patientPendingPaymentSms(input: {
    locale: string | null
    clinicName: string
    startsAt: Date
    method: PaymentMethod | null
    manageUrl: string
}): string {
    const locale = readerLocale(input.locale)
    const copy = PATIENT_COPY[locale]
    const payment = PAYMENT_COPY[locale]
    return smsLines([
        input.clinicName,
        payment.pendingSubject,
        visitTime(copy, locale, input.startsAt),
        input.method === null ? null : `${payment.paymentMethod}: ${payment.methods[input.method]}`,
        payment.smsInstructions,
        input.manageUrl
    ])
}

/** Confirmed, declined, or cancelled by the clinic, with the clinic's note when it left one. */
export function patientStatusSms(input: {
    locale: string | null
    status: PatientNoticeStatus
    clinicName: string
    startsAt: Date
    clinicNote: string | null
}): string {
    const locale = readerLocale(input.locale)
    const copy = PATIENT_COPY[locale]
    const subject = {
        confirmed: copy.confirmedSubject,
        declined: copy.declinedSubject,
        cancelled: copy.cancelledSubject
    }[input.status]
    return smsLines([
        input.clinicName,
        subject,
        visitTime(copy, locale, input.startsAt),
        input.clinicNote === null ? null : `${copy.clinicNote}: ${input.clinicNote}`
    ])
}

/** The one-time code that confirms the patient's number. No clinic and no link. */
export function smsCodeText(locale: string | null, code: string): string {
    return PATIENT_COPY[readerLocale(locale)].smsCode.replace('{code}', code)
}
