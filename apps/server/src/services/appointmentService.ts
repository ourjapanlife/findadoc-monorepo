import {
    BookingAppointmentStatus,
    type BookingAppointment,
    type CancelBookingByTokenInput,
    type PatientBookingView,
    type UpdateBookingAppointmentStatusInput
} from '@findadoc/graphql'
import { sql } from 'kysely'
import { isClinicMember, type BookingAccess } from '../booking/access.js'
import {
    APPOINTMENT_STATUS,
    CANCELLED_BY,
    MAX_STATUS_REASON_LENGTH,
    canPatientCancel,
    canStaffMoveTo,
    type AppointmentStatus
} from '../booking/lifecycle.js'
import { clinicPatientCancelledEmail, patientStatusEmail, type PatientNoticeStatus } from '../booking/emailCopy.js'
import { hashPatientToken } from '../booking/links.js'
import { emailFromUnknown, noticeClinic } from '../booking/notifications.js'
import { deliverPatientNotices, replacePatientNotices, type PatientNoticeMessage } from '../booking/patientNotices.js'
import { PAYMENT_METHOD_FIELD_ID } from '../booking/formDefinitions.js'
import { patientPaymentInstructions } from '../booking/patientPayment.js'
import { patientSmsDestination } from '../booking/sms.js'
import { patientStatusSms } from '../booking/smsCopy.js'
import { clinicNameForLocale, emailBrandFor, resolveBookingTarget } from '../booking/target.js'
import { eraseSubmissionAnswers } from '../booking/answerPurge.js'
import { purgeSubmissionUploads } from '../booking/uploadPurge.js'
import { db } from '../kyselyClient.js'
import { errorLogFields, logger } from '../logger.js'
import { ErrorCode, Result } from '../result.js'
import { isStaffCalendarRange } from './availabilityService.js'
import { appointmentStatusFromRow, appointmentStatusToRow } from './staffBookingService.js'

/**
 * Appointment lifecycle for staff and patients.
 *
 * Every status change is a compare-and-set on the current status, so two staff
 * clicking at once (or staff and the patient) cannot both win.
 */

const PATIENT_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32,64}$/

/** A cancelled or declined visit will not happen, so its answers and uploads are purged at once. */
function closesVisit(status: AppointmentStatus): boolean {
    return status === APPOINTMENT_STATUS.CANCELLED || status === APPOINTMENT_STATUS.DECLINED
}

function invalid(field: string): Result<never> {
    return {
        data: undefined as never,
        hasErrors: true,
        errors: [{ field, errorCode: ErrorCode.INVALID_INPUT, httpStatus: 400 }]
    }
}

function notFound(field: string): Result<never> {
    return {
        data: undefined as never,
        hasErrors: true,
        errors: [{ field, errorCode: ErrorCode.NOT_FOUND, httpStatus: 404 }]
    }
}

function parseReason(reason: string | null | undefined): string | null | undefined {
    const trimmed = reason?.trim() ?? ''
    if (trimmed === '') {
        return null
    }
    return trimmed.length > MAX_STATUS_REASON_LENGTH ? undefined : trimmed
}

function answersRecord(value: unknown): Record<string, string> {
    if (typeof value === 'string') {
        return JSON.parse(value) as Record<string, string>
    }
    return (value ?? {}) as Record<string, string>
}

function appointmentFromRow(row: {
    id: string
    booking_submission_id: string | null
    facility_id: string | null
    starts_at: string
    ends_at: string
    duration_minutes: number
    status: string
    patient_name: string | null
    practitioner_id: string | null
}): BookingAppointment {
    return {
        id: row.id,
        bookingSubmissionId: row.booking_submission_id,
        facilityId: row.facility_id,
        startsAt: new Date(row.starts_at).toISOString(),
        endsAt: new Date(row.ends_at).toISOString(),
        durationMinutes: row.duration_minutes,
        status: appointmentStatusFromRow(row.status) ?? BookingAppointmentStatus.Requested,
        patientName: row.patient_name,
        practitionerId: row.practitioner_id
    }
}

function appointmentQuery() {
    return db.selectFrom('booking_appointments as appointment')
        .leftJoin('booking_submissions as booking', 'booking.id', 'appointment.booking_submission_id')
        .select([
            'appointment.id',
            'appointment.booking_submission_id',
            'appointment.facility_id',
            'appointment.clinic_site_id',
            'appointment.starts_at',
            'appointment.ends_at',
            'appointment.duration_minutes',
            'appointment.status',
            'appointment.practitioner_id',
            'booking.answers',
            'booking.locale',
            'booking.sms_opt_in',
            'booking.sms_verified_at',
            sql<string | null>`booking.answers->>'fullName'`.as('patient_name')
        ])
}

/** Appointments on one clinic calendar, every status, so staff see cancellations too. */
export async function listClinicAppointments(
    clinicIdOrSlug: string,
    fromIso: string,
    toIso: string,
    access: BookingAccess
): Promise<BookingAppointment[]> {
    const target = await resolveBookingTarget(clinicIdOrSlug)
    if (target === undefined || target.facilityId === null || !isClinicMember(access, target.facilityId)) {
        return []
    }
    const from = new Date(fromIso)
    const to = new Date(toIso)
    if (!isStaffCalendarRange(from, to)) {
        return []
    }

    const rows = await appointmentQuery()
        .where('appointment.facility_id', '=', target.facilityId)
        .where('appointment.starts_at', '<', to.toISOString())
        .where('appointment.ends_at', '>', from.toISOString())
        .orderBy('appointment.starts_at')
        .execute()
    return rows.map(appointmentFromRow)
}

/** Staff changes the patient hears about. Completed and a move back to pending payment send nothing (§3.2). */
const PATIENT_NOTICE: Partial<Record<AppointmentStatus, PatientNoticeStatus>> = {
    [APPOINTMENT_STATUS.CONFIRMED]: 'confirmed',
    [APPOINTMENT_STATUS.DECLINED]: 'declined',
    [APPOINTMENT_STATUS.CANCELLED]: 'cancelled'
}

type AppointmentRow = NonNullable<Awaited<ReturnType<ReturnType<typeof appointmentQuery>['executeTakeFirst']>>>

/**
 * The email, and the text when the patient asked for SMS, that tell the patient the clinic
 * changed their visit. Built from the answers before a decline or a cancel erases them.
 */
async function patientStatusNotices(
    current: AppointmentRow,
    bookingId: string,
    notice: PatientNoticeStatus,
    reason: string | null
): Promise<PatientNoticeMessage[]> {
    const answers = answersRecord(current.answers)
    const patientEmail = emailFromUnknown(answers.email)
    // Only to a number the patient confirmed with a code. Queued even while SMS is off:
    // the outbox holds the text until SMS is on again.
    const smsTo = patientSmsDestination(current.sms_opt_in === true && current.sms_verified_at !== null, answers.phone)
    if (patientEmail === undefined && smsTo === undefined) {
        return []
    }
    const target = await resolveBookingTarget(current.facility_id ?? current.clinic_site_id ?? '')
    const clinicName = target === undefined ? 'Find a Doc, Japan' : clinicNameForLocale(target, current.locale)
    const startsAt = new Date(current.starts_at)
    const notices: PatientNoticeMessage[] = []
    if (patientEmail !== undefined) {
        notices.push({
            channel: 'email',
            destination: patientEmail,
            email: patientStatusEmail({
                locale: current.locale,
                status: notice,
                clinicName,
                startsAt,
                durationMinutes: current.duration_minutes,
                reference: bookingId,
                clinicNote: reason,
                brand: emailBrandFor(target, current.locale)
            })
        })
    }
    if (smsTo !== undefined) {
        notices.push({
            channel: 'sms',
            destination: smsTo,
            body: patientStatusSms({ locale: current.locale, status: notice, clinicName, startsAt, clinicNote: reason })
        })
    }
    return notices
}

/**
 * Sends a booking's notices after its status change commits. The change stands whatever
 * happens here: a notice that is not sent stays in the outbox for the scheduled retry.
 */
async function sendQueuedNotices(bookingId: string): Promise<void> {
    try {
        await deliverPatientNotices({ bookingId })
    } catch (error) {
        logger.error('Patient notice delivery failed after a status change', { bookingId, ...errorLogFields(error) })
    }
}

/** Staff confirm, decline, cancel, or complete. Declined and cancelled free the slot. */
export async function updateAppointmentStatus(
    input: UpdateBookingAppointmentStatusInput,
    access: BookingAccess,
    actorSub: string | undefined
): Promise<Result<BookingAppointment>> {
    const next = appointmentStatusToRow(input.status)
    if (next === APPOINTMENT_STATUS.REQUESTED) {
        return invalid('status')
    }
    const reason = parseReason(input.reason)
    if (reason === undefined) {
        return invalid('reason')
    }

    const current = await appointmentQuery()
        .where('appointment.id', '=', input.appointmentId)
        .executeTakeFirst()
    if (current === undefined || !isClinicMember(access, current.facility_id)) {
        return notFound('appointmentId')
    }
    if (!canStaffMoveTo(current.status, next)) {
        return invalid('status')
    }

    const bookingId = current.booking_submission_id
    const notice = PATIENT_NOTICE[next]
    const notices = notice === undefined || bookingId === null
        ? []
        : await patientStatusNotices(current, bookingId, notice, reason)
    const changed = await db.transaction().execute(async transaction => {
        const updated = await transaction.updateTable('booking_appointments')
            .set({
                status: next,
                status_changed_at: sql`now()`,
                status_changed_by: actorSub ?? null,
                status_reason: reason,
                status_reason_purged_at: null,
                cancelled_by: next === APPOINTMENT_STATUS.CANCELLED ? CANCELLED_BY.CLINIC : null,
                updated_date: sql`now()`
            })
            .where('id', '=', current.id)
            .where('status', '=', current.status)
            .executeTakeFirst()
        if (Number(updated.numUpdatedRows) !== 1) {
            return false
        }
        if (bookingId !== null) {
            // Written before the erase, in the same commit, so the notice outlives the answers.
            await replacePatientNotices(transaction, { bookingId, appointmentId: current.id, status: next }, notices)
        }
        if (closesVisit(next) && bookingId !== null) {
            await eraseSubmissionAnswers(transaction, bookingId)
        }
        return true
    })
    if (!changed) {
        // Someone else changed it first.
        return invalid('status')
    }
    if (closesVisit(next) && bookingId !== null) {
        await purgeSubmissionUploads(bookingId)
    }

    if (bookingId !== null && notices.length > 0) {
        await sendQueuedNotices(bookingId)
    }

    return { data: appointmentFromRow({ ...current, status: next }), hasErrors: false }
}

async function appointmentForToken(token: string) {
    const trimmed = token.trim()
    if (!PATIENT_TOKEN_PATTERN.test(trimmed)) {
        return undefined
    }
    return db.selectFrom('booking_submissions as booking')
        .leftJoin('booking_appointments as appointment', 'appointment.booking_submission_id', 'booking.id')
        .select([
            'booking.id as booking_id',
            'booking.facility_id',
            'booking.clinic_site_id',
            'booking.answers',
            'appointment.id as appointment_id',
            'appointment.status',
            'appointment.starts_at',
            'appointment.ends_at',
            'appointment.duration_minutes'
        ])
        .where('booking.cancel_token_hash', '=', hashPatientToken(trimmed))
        .executeTakeFirst()
}

type TokenRow = NonNullable<Awaited<ReturnType<typeof appointmentForToken>>>

async function patientView(row: TokenRow): Promise<PatientBookingView> {
    const target = await resolveBookingTarget(row.facility_id ?? row.clinic_site_id ?? '')
    const startsAt = row.starts_at === null ? null : new Date(row.starts_at)
    return {
        clinicId: row.facility_id ?? row.clinic_site_id,
        clinicName: target?.clinicName ?? '',
        clinicNameJa: target?.clinicNameJa ?? '',
        branding: target?.branding ?? null,
        startsAt: startsAt?.toISOString() ?? null,
        endsAt: row.ends_at === null ? null : new Date(row.ends_at).toISOString(),
        status: appointmentStatusFromRow(row.status),
        canCancel: row.status !== null && startsAt !== null && canPatientCancel(row.status, startsAt),
        payment: row.status === APPOINTMENT_STATUS.PENDING_PAYMENT
            ? await patientPaymentInstructions({
                facilityId: row.facility_id,
                paymentAnswer: answersRecord(row.answers)[PAYMENT_METHOD_FIELD_ID]
            })
            : null
    }
}

/** The patient's own booking. An unknown token reads as null. */
export async function getPatientBooking(token: string): Promise<PatientBookingView | null> {
    const row = await appointmentForToken(token)
    return row === undefined ? null : patientView(row)
}

export async function cancelBookingByToken(input: CancelBookingByTokenInput): Promise<Result<PatientBookingView>> {
    const reason = parseReason(input.reason)
    if (reason === undefined) {
        return invalid('reason')
    }
    const row = await appointmentForToken(input.token)
    if (row === undefined || row.appointment_id === null || row.status === null || row.starts_at === null) {
        return notFound('token')
    }
    if (!canPatientCancel(row.status, new Date(row.starts_at))) {
        return invalid('token')
    }

    const appointmentId = row.appointment_id
    const currentStatus = row.status
    const changed = await db.transaction().execute(async transaction => {
        const updated = await transaction.updateTable('booking_appointments')
            .set({
                status: APPOINTMENT_STATUS.CANCELLED,
                status_changed_at: sql`now()`,
                status_changed_by: null,
                status_reason: reason,
                status_reason_purged_at: null,
                cancelled_by: CANCELLED_BY.PATIENT,
                updated_date: sql`now()`
            })
            .where('id', '=', appointmentId)
            .where('status', '=', currentStatus)
            .executeTakeFirst()
        if (Number(updated.numUpdatedRows) !== 1) {
            return false
        }
        // The patient cancelled, so a clinic notice still waiting to be sent no longer holds.
        await replacePatientNotices(
            transaction,
            { bookingId: row.booking_id, appointmentId, status: APPOINTMENT_STATUS.CANCELLED },
            []
        )
        await eraseSubmissionAnswers(transaction, row.booking_id)
        return true
    })
    if (!changed) {
        return invalid('token')
    }
    await purgeSubmissionUploads(row.booking_id)

    const cancelled = { ...row, status: APPOINTMENT_STATUS.CANCELLED }
    const view = await patientView(cancelled)
    const answers = answersRecord(row.answers)
    await noticeClinic({
        target: { facilityId: row.facility_id, clinicSiteId: row.clinic_site_id },
        bookingId: row.booking_id,
        patientEmail: emailFromUnknown(answers.email),
        email: clinicPatientCancelledEmail({
            clinicName: view.clinicName,
            startsAt: new Date(row.starts_at),
            durationMinutes: row.duration_minutes,
            bookingId: row.booking_id,
            patientName: answers.fullName ?? '',
            reason
        })
    })

    return { data: view, hasErrors: false }
}
