import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ensureBookingPlan } from '../src/listing/bookingPlans.js'
import { faker } from '@faker-js/faker'
import {
    BookingAppointmentStatus,
    BookingSubmissionStatus,
    ClinicMemberRole,
    HoursRecurrence,
    Locale
} from '@findadoc/graphql'
import { sharedFacilityIds } from './testSetup.test.js'
import { fakePatient, patientAnswers } from './fixtures/fakePatient.js'
import { db } from '../src/kyselyClient.js'
import { MEMBERSHIP_ROLE, type BookingAccess } from '../src/booking/access.js'
import { CURRENT_CONSENT_TEXT_VERSION } from '../src/booking/consentText.js'
import { DEFAULT_BOOKING_FORM_ID } from '../src/booking/formDefinitions.js'
import { MAX_OPEN_SMS_REQUESTS_PER_PHONE, smsRequestBudgetSpent } from '../src/booking/sms.js'
import { toSmsE164 } from '../src/booking/smsPhone.js'
import {
    createSmsVerification,
    generateSmsCode,
    MAX_SMS_CODE_ATTEMPTS,
    purgeSmsVerifications,
    SMS_CODE_TTL_MINUTES,
    SMS_VERIFICATION_RETENTION_HOURS,
    useSmsVerification
} from '../src/booking/smsVerification.js'
import { hashPatientToken } from '../src/booking/links.js'
import { ErrorCode } from '../src/result.js'
import { asJsonb } from '../utils/dbUtils.js'
import { logger } from '../src/logger.js'
import { generateProfessionalNames } from '../src/fakeData/fakeHealthcareProfessionals.js'
import * as notifications from '../src/booking/notifications.js'
import * as availabilityService from '../src/services/availabilityService.js'
import * as bookingService from '../src/services/bookingService.js'
import * as bookingSmsCodeService from '../src/services/bookingSmsCodeService.js'
import * as appointmentService from '../src/services/appointmentService.js'
import * as clinicAccessService from '../src/services/clinicAccessService.js'
import * as interpreterService from '../src/services/interpreterService.js'
import * as staffBookingService from '../src/services/staffBookingService.js'
import * as bookingExportService from '../src/services/bookingExportService.js'

// An admin who is also the clinic owner of the clinics under test. Being an admin alone reads no booking.
const adminOwner: BookingAccess = { isAdmin: true, memberships: new Map() }
// An admin sets up clinic accounts but reads no booking without a membership.
const adminWithNoClinic: BookingAccess = { isAdmin: true, memberships: new Map() }
const outsider: BookingAccess = {
    isAdmin: false,
    memberships: new Map([[faker.string.uuid(), MEMBERSHIP_ROLE.OWNER]])
}

// A whole hour on a day well in the future, so the patient may still cancel.
const day = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000)
day.setUTCHours(1, 0, 0, 0)
const iso = (minutes: number) => new Date(day.getTime() + minutes * 60 * 1000).toISOString()

// Every request carries this patient's answers. An email argument sends it as another sender.
const patient = fakePatient()
const answers = patientAnswers(patient)
// Another sender, so the patient's cap on open requests does not count the request.
const otherEmail = () => faker.internet.exampleEmail()

async function submit(
    facilityId: string,
    startsAt: string,
    email = patient.email,
    choice: {
        practitionerId?: string
        spokenLanguages?: Locale[]
        confirmedInJapan?: boolean
        healthDataConsent?: boolean
        smsOptIn?: boolean
        phone?: string
        smsVerificationId?: string
        smsCode?: string
    } = {}
) {
    const { phone, ...rest } = choice
    const sent = answers.map(answer => {
        if (answer.fieldId === 'email') {
            return { ...answer, value: email }
        }
        return answer.fieldId === 'phone' && phone !== undefined ? { ...answer, value: phone } : answer
    })
    // An SMS request needs the code texted to its number; tests that are not about the code get one.
    const sentPhone = sent.find(answer => answer.fieldId === 'phone')?.value
    const e164 = rest.smsOptIn === true && rest.smsVerificationId === undefined ? toSmsE164(sentPhone) : null
    const verification = e164 === null ? {} : await codeFor(facilityId, e164)
    return bookingService.submitBooking({
        ...verification,
        clinicSiteId: facilityId,
        formDefinitionId: DEFAULT_BOOKING_FORM_ID,
        formVersion: 1,
        locale: 'en-US',
        answers: sent,
        startsAt,
        durationMinutes: 60,
        confirmedInJapan: true,
        healthDataConsent: true,
        ...rest
    })
}

/** Stores a code for this clinic and number, as requestBookingSmsCode would after texting it. */
async function codeFor(facilityId: string, e164: string) {
    const smsCode = generateSmsCode()
    const { id } = await createSmsVerification({ facilityId, e164, code: smsCode, now: new Date() })
    return { smsVerificationId: id, smsCode }
}

async function openStarts(facilityId: string) {
    return bookingService.getAvailableBookingStarts(facilityId, iso(-60), iso(180), 60)
}

describe('booking flow', () => {
    const createdSubmissionIds: string[] = []
    const createdPractitionerIds: string[] = []

    beforeAll(async () => {
        adminOwner.memberships.set(sharedFacilityIds[0]!, MEMBERSHIP_ROLE.OWNER)
        // An admin sets a clinic up for booking with a booking plan (docs/listing-claims.md).
        await ensureBookingPlan(sharedFacilityIds[0]!, null)
    })

    afterAll(async () => {
        const facilityId = sharedFacilityIds[0]!
        await db.deleteFrom('booking_appointments').where('facility_id', '=', facilityId).execute()
        if (createdSubmissionIds.length > 0) {
            await db.deleteFrom('booking_submissions').where('id', 'in', createdSubmissionIds).execute()
        }
        await db.deleteFrom('clinic_availability_windows').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('clinic_weekly_hours').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('clinic_availability_closures').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('clinic_memberships').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_settings').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_interpretation').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_sms_verifications').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_sms').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('clinic_interpreters').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_plans').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('facility_verifications').where('facility_id', '=', facilityId).execute()
        if (createdPractitionerIds.length > 0) {
            await db.deleteFrom('hps_facilities').where('hps_id', 'in', createdPractitionerIds).execute()
            await db.deleteFrom('hps').where('id', 'in', createdPractitionerIds).execute()
        }
    })

    async function addDoctor(facilityId: string, lastName: string, spokenLanguages: Locale[]): Promise<string> {
        const now = new Date().toISOString()
        const names = generateProfessionalNames()
            .map(name => (name.locale === Locale.EnUs ? { ...name, lastName } : name))
        const row = await db.insertInto('hps')
            .values({
                names: asJsonb(names),
                degrees: asJsonb([]),
                primary_license: null,
                additional_credentials: asJsonb([]),
                license_review: null,
                license_recommendation: null,
                specialties: asJsonb([]),
                spoken_languages: asJsonb(spokenLanguages),
                additional_info_for_patients: null,
                email: null,
                created_date: now,
                updated_date: now
            })
            .returning('id')
            .executeTakeFirstOrThrow()
        await db.insertInto('hps_facilities').values({ hps_id: row.id, facilities_id: facilityId }).execute()
        createdPractitionerIds.push(row.id)
        return row.id
    }

    it('does not book a facility until its booking settings are saved', async () => {
        const facilityId = sharedFacilityIds[0]!
        await db.deleteFrom('booking_settings').where('facility_id', '=', facilityId).execute()

        expect(await bookingService.getBookingForm(facilityId)).toBeNull()
        expect((await submit(facilityId, iso(0))).hasErrors).toBe(true)

        const saved = await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [15, 30, 45, 60],
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID]
        }, adminOwner)
        expect(saved.hasErrors).toBe(false)
        expect(saved.data.defaultDuration).toBe(30)
        expect(await bookingService.getBookingForm(facilityId)).not.toBeNull()
    })

    it('does not book a facility with saved settings but no booking plan', async () => {
        const facilityId = sharedFacilityIds[0]!
        await db.deleteFrom('booking_plans').where('facility_id', '=', facilityId).execute()
        try {
            expect(await bookingService.getBookingForm(facilityId)).toBeNull()
            expect((await submit(facilityId, iso(0))).hasErrors).toBe(true)
        } finally {
            await ensureBookingPlan(facilityId, null)
        }
        expect(await bookingService.getBookingForm(facilityId)).not.toBeNull()
    })

    it('saves a default visit length the clinic offers and rejects one it does not', async () => {
        const facilityId = sharedFacilityIds[0]!
        const saved = await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [15, 30, 45, 60],
            defaultDuration: 45,
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID]
        }, adminOwner)
        expect(saved.hasErrors).toBe(false)
        expect(saved.data.defaultDuration).toBe(45)
        expect((await bookingService.getBookingForm(facilityId))?.defaultDuration).toBe(45)

        const rejected = await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [15, 30],
            defaultDuration: 45,
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID]
        }, adminOwner)
        expect(rejected.hasErrors).toBe(true)
    })

    it('offers and accepts only half-hour starts when the clinic has no 15- or 45-minute visit', async () => {
        const facilityId = sharedFacilityIds[0]!
        const at = (minutes: number) => iso(5 * 24 * 60 + minutes)
        const halfHourOnly = await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [30, 60],
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID]
        }, adminOwner)
        expect(halfHourOnly.hasErrors).toBe(false)
        try {
            const window = await availabilityService.createClinicAvailabilityWindow(
                { clinicSiteId: facilityId, startsAt: at(0), endsAt: at(120) },
                'test|staff',
                adminOwner
            )
            expect(window.hasErrors).toBe(false)

            expect(await bookingService.getAvailableBookingStarts(facilityId, at(-60), at(180), 60))
                .toEqual([at(0), at(30), at(60)])

            const offGrid = await submit(facilityId, at(15), otherEmail())
            expect(offGrid.hasErrors).toBe(true)
            expect(offGrid.errors?.[0]?.field).toBe('startsAt')

            const onGrid = await submit(facilityId, at(30), otherEmail())
            expect(onGrid.hasErrors).toBe(false)
            createdSubmissionIds.push(onGrid.data.id)
        } finally {
            await clinicAccessService.updateBookingSettings({
                facilityId,
                allowedDurations: [15, 30, 45, 60],
                formDefinitionIds: [DEFAULT_BOOKING_FORM_ID]
            }, adminOwner)
        }
    })

    it('holds a requested slot, confirms it, and frees it when the patient cancels', async () => {
        const facilityId = sharedFacilityIds[0]!

        // Two painted 30-minute blocks still hold one 60-minute visit.
        for (const [start, end] of [[0, 30], [30, 60]] as const) {
            const window = await availabilityService.createClinicAvailabilityWindow(
                { clinicSiteId: facilityId, startsAt: iso(start), endsAt: iso(end) },
                'test|staff',
                adminOwner
            )
            expect(window.hasErrors).toBe(false)
        }
        expect(await openStarts(facilityId)).toEqual([iso(0)])

        // Both Book page boxes are required, and a refused request holds nothing.
        const notInJapan = await submit(facilityId, iso(0), undefined, { confirmedInJapan: false })
        expect(notInJapan.errors?.[0]?.field).toBe('confirmedInJapan')
        const noConsent = await submit(facilityId, iso(0), undefined, { healthDataConsent: false })
        expect(noConsent.errors?.[0]?.field).toBe('healthDataConsent')
        expect(await openStarts(facilityId)).toEqual([iso(0)])

        const before = Date.now()
        const submitted = await submit(facilityId, iso(0))
        expect(submitted.hasErrors).toBe(false)
        createdSubmissionIds.push(submitted.data.id)
        expect(await openStarts(facilityId)).toEqual([])

        const consent = await db.selectFrom('booking_submissions')
            .select(['health_data_consented_at', 'consent_text_version'])
            .where('id', '=', submitted.data.id)
            .executeTakeFirstOrThrow()
        expect(new Date(consent.health_data_consented_at!).getTime()).toBeGreaterThanOrEqual(before - 1000)
        // The server stamps the wording version; the client never sends it (spec §6).
        expect(consent.consent_text_version).toBe(CURRENT_CONSENT_TEXT_VERSION)

        // A second patient cannot take the held slot.
        expect((await submit(facilityId, iso(0))).hasErrors).toBe(true)

        const listed = await staffBookingService.searchBookingSubmissions({ facilityId }, adminOwner)
        const row = listed.find(item => item.id === submitted.data.id)
        expect(row?.appointmentStatus).toBe(BookingAppointmentStatus.Requested)
        expect(row?.patientName).toBe(patient.fullName)

        const confirmed = await appointmentService.updateAppointmentStatus(
            { appointmentId: submitted.data.appointmentId!, status: BookingAppointmentStatus.Confirmed },
            adminOwner,
            'test|staff'
        )
        expect(confirmed.data.status).toBe(BookingAppointmentStatus.Confirmed)
        // A confirmed visit keeps the answers the clinic needs for it.
        const confirmedDetail = await staffBookingService.getBookingSubmissionDetail(submitted.data.id, adminOwner)
        expect(confirmedDetail?.answersPurgedAt).toBeNull()
        expect(confirmedDetail?.answers.find(answer => answer.fieldId === 'fullName')?.value).toBe(patient.fullName)

        // Confirming twice is a stale transition.
        const again = await appointmentService.updateAppointmentStatus(
            { appointmentId: submitted.data.appointmentId!, status: BookingAppointmentStatus.Confirmed },
            adminOwner,
            'test|staff'
        )
        expect(again.hasErrors).toBe(true)

        // The submitter gets the token once; the database keeps only its hash.
        const token = submitted.data.manageToken!
        const stored = await db.selectFrom('booking_submissions')
            .select('cancel_token_hash')
            .where('id', '=', submitted.data.id)
            .executeTakeFirstOrThrow()
        expect(stored.cancel_token_hash).toBe(hashPatientToken(token))

        const view = await appointmentService.getPatientBooking(token)
        expect(view?.canCancel).toBe(true)
        expect(view?.status).toBe(BookingAppointmentStatus.Confirmed)
        expect(await appointmentService.getPatientBooking(faker.string.alphanumeric(43))).toBeNull()

        const cancelReason = faker.lorem.sentence()
        const cancelled = await appointmentService.cancelBookingByToken({ token, reason: cancelReason })
        expect(cancelled.data.status).toBe(BookingAppointmentStatus.Cancelled)
        expect(cancelled.data.canCancel).toBe(false)
        // The patient can book the same clinic again from the manage page.
        expect(cancelled.data.clinicId).toBe(facilityId)
        expect(await openStarts(facilityId)).toEqual([iso(0)])

        const detail = await staffBookingService.getBookingSubmissionDetail(submitted.data.id, adminOwner)
        expect(detail?.statusReason).toBe(cancelReason)
        // The patient's cancel erases their answers in the same call.
        expect(detail?.answers).toEqual([])
        expect(detail?.answersPurgedAt).not.toBeNull()
        const erased = await db.selectFrom('booking_submissions')
            .select('answers')
            .where('id', '=', submitted.data.id)
            .executeTakeFirstOrThrow()
        expect(erased.answers).toEqual({})
        const listedAfter = await staffBookingService.searchBookingSubmissions({ facilityId }, adminOwner)
        expect(listedAfter.find(item => item.id === submitted.data.id)?.patientName).toBeNull()

        // The manage link still opens, with no answers in it.
        const afterView = await appointmentService.getPatientBooking(token)
        expect(afterView?.status).toBe(BookingAppointmentStatus.Cancelled)
        expect(afterView).not.toHaveProperty('answers')
        for (const value of Object.values(patient)) {
            expect(JSON.stringify(afterView)).not.toContain(value)
        }
    })

    it('hides one clinic\'s bookings and calendar from another clinic\'s members', async () => {
        const facilityId = sharedFacilityIds[0]!
        const id = createdSubmissionIds[0]!

        expect(await staffBookingService.getBookingSubmissionDetail(id, outsider)).toBeNull()
        expect(await staffBookingService.searchBookingSubmissions({ facilityId }, outsider)).toEqual([])
        expect(await staffBookingService.searchBookingSubmissions({}, outsider)).toEqual([])
        expect(await staffBookingService.countBookingSubmissions({}, outsider)).toBe(0)
        expect(await availabilityService.listClinicAvailabilityWindows(facilityId, iso(-60), iso(180), outsider))
            .toEqual([])
        expect(await appointmentService.listClinicAppointments(facilityId, iso(-60), iso(180), outsider)).toEqual([])

        const created = await availabilityService.createClinicAvailabilityWindow(
            { clinicSiteId: facilityId, startsAt: iso(120), endsAt: iso(150) },
            'test|outsider',
            outsider
        )
        expect(created.hasErrors).toBe(true)
    })

    it('caps the open requests one email holds at one clinic', async () => {
        const facilityId = sharedFacilityIds[0]!
        const window = await availabilityService.createClinicAvailabilityWindow(
            { clinicSiteId: facilityId, startsAt: iso(240), endsAt: iso(540) },
            'test|staff',
            adminOwner
        )
        expect(window.hasErrors).toBe(false)

        // One sender, written three ways: the cap counts the email in any case.
        const flood = faker.internet.exampleEmail().toLowerCase()
        const [local, domain] = flood.split('@')
        const spellings = [flood, `${local}@${domain?.toUpperCase()}`, flood.toUpperCase()]
        const held: string[] = []
        for (const [start, email] of [[240, spellings[0]], [300, spellings[1]], [360, spellings[2]]] as const) {
            const submitted = await submit(facilityId, iso(start), email)
            expect(submitted.hasErrors).toBe(false)
            createdSubmissionIds.push(submitted.data.id)
            held.push(submitted.data.appointmentId!)
        }

        const refused = await submit(facilityId, iso(420), flood)
        expect(refused.errors?.[0]?.errorCode).toBe(ErrorCode.OPEN_REQUEST_LIMIT)
        // Another sender can still book the free time.
        const other = await submit(facilityId, iso(420), otherEmail())
        expect(other.hasErrors).toBe(false)
        createdSubmissionIds.push(other.data.id)

        // An answered request no longer counts.
        const declined = await appointmentService.updateAppointmentStatus(
            { appointmentId: held[0]!, status: BookingAppointmentStatus.Declined },
            adminOwner,
            'test|staff'
        )
        expect(declined.hasErrors).toBe(false)
        const afterDecline = await submit(facilityId, iso(480), flood)
        expect(afterDecline.hasErrors).toBe(false)
        createdSubmissionIds.push(afterDecline.data.id)
    })

    it('opens weekly hours without painting, and a closure takes them away', async () => {
        const facilityId = sharedFacilityIds[0]!
        // The next day, 10:00-11:00 JST: nothing painted there.
        const next = (minutes: number) => iso(24 * 60 + minutes)
        const nextStarts = () => bookingService.getAvailableBookingStarts(facilityId, next(-60), next(120), 60)
        const jstWeekday = new Date(new Date(next(0)).getTime() + 9 * 60 * 60 * 1000).getUTCDay() || 7

        expect(await nextStarts()).toEqual([])
        const hours = await availabilityService.setClinicWeeklyHours({
            facilityId,
            hours: [
                { weekday: jstWeekday, startMinute: 600, endMinute: 630 },
                { weekday: jstWeekday, startMinute: 630, endMinute: 660 }
            ]
        }, 'test|staff', adminOwner)
        // Touching blocks are stored as one.
        expect(hours.data.map(block => [block.startMinute, block.endMinute])).toEqual([[600, 660]])
        expect(await nextStarts()).toEqual([next(0)])

        expect((await availabilityService.setClinicWeeklyHours({
            facilityId,
            hours: [{ weekday: jstWeekday, startMinute: 605, endMinute: 660 }]
        }, 'test|outsider', adminOwner)).hasErrors).toBe(true)
        expect((await availabilityService.setClinicWeeklyHours({ facilityId, hours: [] }, 'test|outsider', outsider))
            .hasErrors).toBe(true)

        const closure = await availabilityService.createClinicAvailabilityClosure(
            { clinicId: facilityId, startsAt: next(30), endsAt: next(60), reason: faker.lorem.sentence() },
            'test|staff',
            adminOwner
        )
        expect(closure.hasErrors).toBe(false)
        expect(await nextStarts()).toEqual([])
        expect(await availabilityService.listClinicAvailabilityClosures(facilityId, next(-60), next(120), outsider))
            .toEqual([])

        const reopened = await availabilityService.deleteClinicAvailabilityClosure(closure.data.id, adminOwner)
        expect(reopened.data.isSuccessful).toBe(true)
        expect(await nextStarts()).toEqual([next(0)])

        await availabilityService.setClinicWeeklyHours({ facilityId, hours: [] }, 'test|staff', adminOwner)
    })

    it('opens hours that repeat every other week only on their weeks (#203)', async () => {
        const facilityId = sharedFacilityIds[0]!
        const next = (minutes: number) => iso(24 * 60 + minutes)
        const nextWeek = (minutes: number) => iso(8 * 24 * 60 + minutes)
        const jstDay = (value: string) => new Date(new Date(value).getTime() + 9 * 60 * 60 * 1000)
        const jstWeekday = jstDay(next(0)).getUTCDay() || 7
        const anchorDate = jstDay(next(0)).toISOString().slice(0, 10)
        const repeat = { recurrence: HoursRecurrence.Interval, intervalWeeks: 2, anchorDate }

        const hours = await availabilityService.setClinicWeeklyHours({
            facilityId,
            hours: [{ weekday: jstWeekday, startMinute: 600, endMinute: 660, repeat }]
        }, 'test|staff', adminOwner)
        expect(hours.hasErrors).toBe(false)
        expect(hours.data[0]?.repeat).toEqual({
            ...repeat,
            weekOfMonth: null,
            startsOn: null,
            endsOn: null
        })
        expect(await bookingService.getAvailableBookingStarts(facilityId, next(-60), next(120), 60))
            .toEqual([next(0)])
        // A week later is the off week.
        expect(await bookingService.getAvailableBookingStarts(facilityId, nextWeek(-60), nextWeek(120), 60))
            .toEqual([])

        // An anchor on another weekday is refused.
        expect((await availabilityService.setClinicWeeklyHours({
            facilityId,
            hours: [{ weekday: (jstWeekday % 7) + 1, startMinute: 600, endMinute: 660, repeat }]
        }, 'test|staff', adminOwner)).hasErrors).toBe(true)

        await availabilityService.setClinicWeeklyHours({ facilityId, hours: [] }, 'test|staff', adminOwner)
    })

    it('refuses a repeat row with its required field missing (#203)', async () => {
        const facilityId = sharedFacilityIds[0]!
        const insert = (row: { recurrence: string, interval_weeks?: number, anchor_date?: string }) =>
            db.insertInto('clinic_weekly_hours')
                .values({ facility_id: facilityId, weekday: 1, start_minute: 540, end_minute: 720, ...row })
                .execute()
        // 2 November 2026 is a Monday, so only the missing field can fail the check.
        await expect(insert({ recurrence: 'interval', anchor_date: '2026-11-02' })).rejects.toThrow()
        await expect(insert({ recurrence: 'monthly_nth' })).rejects.toThrow()
        expect(await db.selectFrom('clinic_weekly_hours').select('id').where('facility_id', '=', facilityId).execute())
            .toEqual([])
    })

    it('purges the patient\'s files when the clinic declines the visit', async () => {
        const facilityId = sharedFacilityIds[0]!
        const at = (minutes: number) => iso(3 * 24 * 60 + minutes)
        const window = await availabilityService.createClinicAvailabilityWindow(
            { clinicSiteId: facilityId, startsAt: at(0), endsAt: at(60) },
            'test|staff',
            adminOwner
        )
        expect(window.hasErrors).toBe(false)
        const submitted = await submit(facilityId, at(0), otherEmail())
        expect(submitted.hasErrors).toBe(false)
        createdSubmissionIds.push(submitted.data.id)

        const upload = await db.insertInto('booking_uploads')
            .values({
                facility_id: facilityId,
                clinic_site_id: null,
                booking_submission_id: submitted.data.id,
                field_id: 'insuranceDocument',
                object_key: `uploads/booking/${facilityId}/test-purge/card.jpg`,
                content_type: 'image/jpeg',
                file_name: faker.system.commonFileName('jpg'),
                byte_size: 10,
                sensitivity: 'identity_document',
                retain_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                purged_at: null
            })
            .returning('id')
            .executeTakeFirstOrThrow()

        const declined = await appointmentService.updateAppointmentStatus(
            { appointmentId: submitted.data.appointmentId!, status: BookingAppointmentStatus.Declined },
            adminOwner,
            'test|staff'
        )
        expect(declined.hasErrors).toBe(false)

        const row = await db.selectFrom('booking_uploads')
            .select(['purged_at', 'object_key', 'file_name'])
            .where('id', '=', upload.id)
            .executeTakeFirstOrThrow()
        expect(row.purged_at).not.toBeNull()
        expect(row.object_key).toBe(`purged/${upload.id}`)
        expect(row.file_name).toBe('')
        expect((await staffBookingService.createStaffBookingDownloadUrl(upload.id, 'http://127.0.0.1:4000', adminOwner))
            .hasErrors).toBe(true)

        // The decline erases the answers too.
        const detail = await staffBookingService.getBookingSubmissionDetail(submitted.data.id, adminOwner)
        expect(detail?.answers).toEqual([])
        expect(detail?.answersPurgedAt).not.toBeNull()
        await db.deleteFrom('booking_uploads').where('id', '=', upload.id).execute()
    })

    it('books two doctors at the same time, and picks one who speaks the language', async () => {
        const facilityId = sharedFacilityIds[0]!
        // Two days on, 10:00-11:00 JST: no clinic hours there.
        const later = (minutes: number) => iso(2 * 24 * 60 + minutes)
        const jstWeekday = new Date(new Date(later(0)).getTime() + 9 * 60 * 60 * 1000).getUTCDay() || 7
        const english = await addDoctor(facilityId, 'English', [Locale.EnUs])
        const japanese = await addDoctor(facilityId, 'Japanese', [Locale.JaJp])
        for (const practitionerId of [english, japanese]) {
            const hours = await availabilityService.setClinicWeeklyHours({
                facilityId,
                practitionerId,
                hours: [{ weekday: jstWeekday, startMinute: 600, endMinute: 660 }]
            }, 'test|staff', adminOwner)
            expect(hours.data[0]?.practitionerId).toBe(practitionerId)
        }

        const form = await bookingService.getBookingForm(facilityId)
        expect(form?.practitioners.filter(doctor => doctor.hasOwnSchedule).map(doctor => doctor.id).sort())
            .toEqual([english, japanese].sort())
        expect(form?.languages).toEqual(expect.arrayContaining([Locale.EnUs, Locale.JaJp]))

        const starts = (practitionerId?: string, spokenLanguages?: Locale[]) =>
            bookingService.getAvailableBookingStarts(
                facilityId, later(-60), later(120), 60, practitionerId, spokenLanguages
            )
        expect(await starts()).toEqual([later(0)])
        expect(await starts(english)).toEqual([later(0)])
        expect(await starts(undefined, [Locale.EnUs])).toEqual([later(0)])

        // The English speaker takes the first English request.
        const first = await submit(facilityId, later(0), otherEmail(), { spokenLanguages: [Locale.EnUs] })
        expect(first.hasErrors).toBe(false)
        createdSubmissionIds.push(first.data.id)
        const firstDetail = await staffBookingService.getBookingSubmissionDetail(first.data.id, adminOwner)
        expect(firstDetail?.practitionerId).toBe(english)
        expect(firstDetail?.practitionerNames[0]?.lastName).toBe('English')
        expect(firstDetail?.spokenLanguages).toEqual([Locale.EnUs])

        // That doctor is now busy; the other doctor's 10:00 is still open.
        expect(await starts(english)).toEqual([])
        expect(await starts(undefined, [Locale.EnUs])).toEqual([])
        expect(await starts(japanese)).toEqual([later(0)])

        const second = await submit(facilityId, later(0), otherEmail())
        expect(second.hasErrors).toBe(false)
        createdSubmissionIds.push(second.data.id)
        const appointments = await appointmentService.listClinicAppointments(
            facilityId, later(-60), later(120), adminOwner
        )
        expect(appointments.map(appointment => appointment.practitionerId).sort()).toEqual([english, japanese].sort())

        expect((await submit(facilityId, later(0), otherEmail())).hasErrors).toBe(true)
        expect((await submit(facilityId, later(0), otherEmail(), {
            practitionerId: faker.string.uuid()
        })).errors?.[0]?.field).toBe('practitionerId')

        // A clinic-wide closure closes every doctor.
        await appointmentService.updateAppointmentStatus(
            { appointmentId: second.data.appointmentId!, status: BookingAppointmentStatus.Cancelled },
            adminOwner,
            'test|staff'
        )
        expect(await starts(japanese)).toEqual([later(0)])
        const closure = await availabilityService.createClinicAvailabilityClosure(
            { clinicId: facilityId, startsAt: later(0), endsAt: later(60) },
            'test|staff',
            adminOwner
        )
        expect(await starts(japanese)).toEqual([])
        await availabilityService.deleteClinicAvailabilityClosure(closure.data.id, adminOwner)
    })

    it('books a doctor with an interpreter, inside the interpreter hours and capacity (#205)', async () => {
        const facilityId = sharedFacilityIds[0]!
        // Three days on, 10:00-12:00 JST, so the earlier doctor test does not share the hours.
        const later = (minutes: number) => iso(3 * 24 * 60 + minutes)
        const jstWeekday = new Date(new Date(later(0)).getTime() + 9 * 60 * 60 * 1000).getUTCDay() || 7
        const first = await addDoctor(facilityId, 'JapaneseOne', [Locale.JaJp])
        const second = await addDoctor(facilityId, 'JapaneseTwo', [Locale.JaJp])
        // Lists Nepali for the clinic but works another weekday.
        const nepaliSpeaker = await addDoctor(facilityId, 'Nepali', [Locale.NeNp])
        for (const practitionerId of [first, second]) {
            await availabilityService.setClinicWeeklyHours({
                facilityId, practitionerId, hours: [{ weekday: jstWeekday, startMinute: 600, endMinute: 720 }]
            }, 'test|staff', adminOwner)
        }
        await availabilityService.setClinicWeeklyHours({
            facilityId,
            practitionerId: nepaliSpeaker,
            hours: [{ weekday: jstWeekday % 7 + 1, startMinute: 600, endMinute: 660 }]
        }, 'test|staff', adminOwner)
        // The facility's own list is fake data; empty keeps clinic time out of the Nepali checks.
        const original = await db.selectFrom('facilities')
            .select('supported_languages')
            .where('id', '=', facilityId)
            .executeTakeFirstOrThrow()
        await db.updateTable('facilities').set({ supported_languages: '[]' }).where('id', '=', facilityId).execute()
        // Fake doctors on clinic time speak random languages, so close clinic time around
        // this test's hours: only the doctors above can take a visit.
        const clinicHours = await db.selectFrom('clinic_weekly_hours')
            .select(['weekday', 'start_minute', 'end_minute'])
            .where('facility_id', '=', facilityId)
            .where('practitioner_id', 'is', null)
            .execute()
        await availabilityService.setClinicWeeklyHours({ facilityId, practitionerId: null, hours: [] }, 'test|staff', adminOwner)
        // An earlier test paints clinic-time windows; none may cover this test's hours.
        await db.deleteFrom('clinic_availability_windows')
            .where('facility_id', '=', facilityId)
            .where('practitioner_id', 'is', null)
            .where('starts_at', '<', later(180))
            .where('ends_at', '>', later(-60))
            .execute()

        const startsFor = (languages: Locale[], from = 0, to = 60) => bookingService.getAvailableBookingStarts(
            facilityId, later(from), later(to), 60, undefined, languages
        )
        try {
            expect(await startsFor([Locale.NeNp])).toEqual([])

            // Turning it on adds one interpreter for every language at every open time.
            await clinicAccessService.setBookingInterpretation({ facilityId, offersInterpretation: true }, adminOwner)
            const [interpreter] = await interpreterService.listClinicInterpreters(facilityId, adminOwner)
            expect(interpreter).toMatchObject({ languages: null, capacity: null, hours: [] })
            const form = await bookingService.getBookingForm(facilityId)
            expect(form?.interpreters).toEqual([{ languages: expect.arrayContaining([Locale.NeNp, Locale.JaJp]) }])
            // Fake doctors add random clinic languages, so find one the clinic does not list.
            const unlisted = Object.values(Locale).find(language =>
                language !== Locale.Und && !(form?.languages ?? []).includes(language))!
            expect(await startsFor([Locale.NeNp])).toEqual([later(0)])
            expect(await startsFor([Locale.NeNp], 60, 120)).toEqual([later(60)])
            // A language the clinic does not list is not covered by the all-languages interpreter.
            expect(await startsFor([unlisted])).toEqual([])

            // Narrow it: Nepali only, 10:00-11:00, one visit at a time.
            const narrowed = await interpreterService.saveClinicInterpreter({
                id: interpreter!.id,
                facilityId,
                label: 'Nepali line',
                languages: [Locale.NeNp],
                capacity: 1,
                hours: [{ weekday: jstWeekday, startMinute: 600, endMinute: 660 }]
            }, adminOwner)
            expect(narrowed.hasErrors).toBe(false)
            expect(await startsFor([Locale.NeNp])).toEqual([later(0)])
            expect(await startsFor([Locale.NeNp], 60, 120)).toEqual([])

            const booked = await submit(facilityId, later(0), otherEmail(), { spokenLanguages: [Locale.NeNp] })
            expect(booked.hasErrors).toBe(false)
            createdSubmissionIds.push(booked.data.id)
            const detail = await staffBookingService.getBookingSubmissionDetail(booked.data.id, adminOwner)
            expect([first, second]).toContain(detail?.practitionerId)
            expect(detail?.spokenLanguages).toEqual([Locale.NeNp])
            expect(detail?.interpreterLabel).toBe('Nepali line')

            // The other doctor is free, but the interpreter is not.
            expect(await startsFor([Locale.NeNp])).toEqual([])
            expect((await submit(facilityId, later(0), otherEmail(), {
                spokenLanguages: [Locale.NeNp]
            })).hasErrors).toBe(true)
            const japanese = await submit(facilityId, later(0), otherEmail(), {
                spokenLanguages: [Locale.JaJp]
            })
            expect(japanese.hasErrors).toBe(false)
            createdSubmissionIds.push(japanese.data.id)
            const japaneseDetail = await staffBookingService.getBookingSubmissionDetail(japanese.data.id, adminOwner)
            expect(japaneseDetail?.interpreterLabel).toBeNull()

            const refused = await interpreterService.deleteClinicInterpreter(interpreter!.id, adminOwner)
            expect(refused.errors?.[0]?.errorCode).toBe(ErrorCode.INTERPRETER_HAS_BOOKINGS)
        } finally {
            await clinicAccessService.setBookingInterpretation({ facilityId, offersInterpretation: false }, adminOwner)
            await availabilityService.setClinicWeeklyHours({
                facilityId,
                practitionerId: null,
                hours: clinicHours.map(row => ({
                    weekday: row.weekday, startMinute: row.start_minute, endMinute: row.end_minute
                }))
            }, 'test|staff', adminOwner)
            await db.updateTable('facilities')
                .set({
                    supported_languages: typeof original.supported_languages === 'string'
                        ? original.supported_languages
                        : JSON.stringify(original.supported_languages)
                })
                .where('id', '=', facilityId)
                .execute()
        }
    })

    it('lets only an admin turn interpretation on or off, and an owner edit interpreters', async () => {
        const facilityId = sharedFacilityIds[0]!
        const owner: BookingAccess = {
            isAdmin: false,
            memberships: new Map([[facilityId, MEMBERSHIP_ROLE.OWNER]])
        }
        const staff: BookingAccess = { ...owner, memberships: new Map([[facilityId, MEMBERSHIP_ROLE.STAFF]]) }

        const refused = await clinicAccessService.setBookingInterpretation(
            { facilityId, offersInterpretation: true },
            owner
        )
        expect(refused.errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)
        const ownerView = await clinicAccessService.getBookingSettings(facilityId, owner)
        expect(ownerView?.offersInterpretation).toBe(false)
        expect(ownerView?.canChangeInterpretation).toBe(false)

        const allowed = await clinicAccessService.setBookingInterpretation(
            { facilityId, offersInterpretation: true },
            adminWithNoClinic
        )
        expect(allowed.data.canChangeInterpretation).toBe(true)
        expect((await clinicAccessService.getBookingSettings(facilityId, owner))?.offersInterpretation).toBe(true)
        const ownerOff = await clinicAccessService.setBookingInterpretation(
            { facilityId, offersInterpretation: false },
            owner
        )
        expect(ownerOff.errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)

        const added = await interpreterService.saveClinicInterpreter(
            { facilityId, label: 'Phone service', languages: null, capacity: null, hours: [] },
            owner
        )
        expect(added.hasErrors).toBe(false)
        expect((await interpreterService.listClinicInterpreters(facilityId, staff)).map(item => item.label))
            .toContain('Phone service')
        expect((await interpreterService.saveClinicInterpreter(
            { facilityId, label: faker.lorem.words(2), languages: null, capacity: null, hours: [] },
            staff
        )).errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)
        expect((await interpreterService.saveClinicInterpreter(
            { facilityId, label: faker.lorem.words(2), languages: null, capacity: null, hours: [] },
            outsider
        )).errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)
        expect(await interpreterService.listClinicInterpreters(facilityId, outsider)).toEqual([])
        expect((await interpreterService.saveClinicInterpreter(
            { facilityId, label: ' ', languages: [], capacity: 0, hours: [] },
            owner
        )).errors?.[0]?.field).toBe('label')
        expect((await interpreterService.saveClinicInterpreter(
            { facilityId: 'not-a-uuid', label: 'Phone service', languages: null, capacity: null, hours: [] },
            adminOwner
        )).errors?.[0]).toMatchObject({ field: 'facilityId', errorCode: ErrorCode.INVALID_INPUT })
        expect((await interpreterService.deleteClinicInterpreter(added.data.id, outsider)).hasErrors).toBe(true)
        expect((await interpreterService.deleteClinicInterpreter(added.data.id, owner)).data.isSuccessful).toBe(true)

        await clinicAccessService.setBookingInterpretation(
            { facilityId, offersInterpretation: false },
            adminWithNoClinic
        )
    })

    it('keeps SMS off everywhere until the API can send it (#206)', async () => {
        const facilityId = sharedFacilityIds[0]!
        const refused = await clinicAccessService.setBookingSms({ facilityId, offersSms: true }, adminWithNoClinic)
        expect(refused.errors?.[0]).toMatchObject({ field: 'offersSms', errorCode: ErrorCode.SMS_NOT_AVAILABLE })
        expect((await clinicAccessService.getBookingSettings(facilityId, adminOwner))?.canChangeSms).toBe(false)

        // A row written another way is ignored too, so no patient is promised a text.
        await db.insertInto('booking_sms').values({ facility_id: facilityId, source: 'admin' }).execute()
        try {
            expect((await bookingService.getBookingForm(facilityId))?.offersSms).toBe(false)
            expect((await submit(facilityId, iso(0), '', { smsOptIn: true })).errors?.[0]?.errorCode)
                .toBe(ErrorCode.SMS_NOT_OFFERED)

            // An admin can still clear that row, so a clinic can be turned off while SMS is off.
            const clinicOwner: BookingAccess = { isAdmin: false, memberships: new Map([[facilityId, 'owner']]) }
            expect((await clinicAccessService.setBookingSms(
                { facilityId, offersSms: false },
                clinicOwner
            )).errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)
            const cleared = await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, adminWithNoClinic)
            expect(cleared.errors).toBeUndefined()
            expect(await db.selectFrom('booking_sms').select('facility_id')
                .where('facility_id', '=', facilityId).execute()).toEqual([])
        } finally {
            await db.deleteFrom('booking_sms').where('facility_id', '=', facilityId).execute()
        }
    })

    describe('once SMS can be sent', () => {
        beforeAll(() => {
            process.env.SMS_ENABLED = 'true'
        })
        afterAll(() => {
            delete process.env.SMS_ENABLED
        })

        it('lets only an admin turn SMS on or off (#206)', async () => {
            const facilityId = sharedFacilityIds[0]!
            const owner: BookingAccess = {
                isAdmin: false,
                memberships: new Map([[facilityId, MEMBERSHIP_ROLE.OWNER]])
            }
            const staff: BookingAccess = { ...owner, memberships: new Map([[facilityId, MEMBERSHIP_ROLE.STAFF]]) }

            for (const member of [owner, staff, outsider]) {
                const refused = await clinicAccessService.setBookingSms({ facilityId, offersSms: true }, member)
                expect(refused.errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)
            }
            const ownerView = await clinicAccessService.getBookingSettings(facilityId, owner)
            expect(ownerView?.offersSms).toBe(false)
            expect(ownerView?.canChangeSms).toBe(false)
            expect((await bookingService.getBookingForm(facilityId))?.offersSms).toBe(false)

            try {
                const allowed = await clinicAccessService.setBookingSms(
                    { facilityId, offersSms: true },
                    adminWithNoClinic
                )
                expect(allowed.data.offersSms).toBe(true)
                expect(allowed.data.canChangeSms).toBe(true)
                expect((await bookingService.getBookingForm(facilityId))?.offersSms).toBe(true)

                const ownerOff = await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, owner)
                expect(ownerOff.errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)
                expect((await clinicAccessService.getBookingSettings(facilityId, owner))?.offersSms).toBe(true)

                expect((await clinicAccessService.setBookingSms(
                    { facilityId: faker.string.uuid(), offersSms: true },
                    adminWithNoClinic
                )).errors?.[0]?.field).toBe('facilityId')
                expect((await clinicAccessService.setBookingSms(
                    { facilityId: 'not-a-uuid', offersSms: true },
                    adminWithNoClinic
                )).errors?.[0]).toMatchObject({ field: 'facilityId', errorCode: ErrorCode.INVALID_INPUT })
            } finally {
                await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, adminWithNoClinic)
            }
            expect((await bookingService.getBookingForm(facilityId))?.offersSms).toBe(false)
        })

        it('texts the receipt and the clinic\'s answer to a patient who asked for SMS', async () => {
            const facilityId = sharedFacilityIds[0]!
            const at = (minutes: number) => iso(7 * 24 * 60 + minutes)
            const window = await availabilityService.createClinicAvailabilityWindow(
                { clinicSiteId: facilityId, startsAt: at(0), endsAt: at(120) },
                'test|staff',
                adminOwner
            )
            expect(window.hasErrors).toBe(false)
            // Spy without replacing it, so each text still goes through the real sender.
            const sms = vi.spyOn(notifications, 'sendBookingSms')
            const info = vi.spyOn(logger, 'info')
            const textsFor = (bookingId: string) => sms.mock.calls
                .map(([input]) => input)
                .filter(input => input.bookingId === bookingId)
                .map(input => input.body)

            try {
                await clinicAccessService.setBookingSms({ facilityId, offersSms: true }, adminWithNoClinic)

                // A landline cannot take a text, so SMS with one is refused before anything is stored.
                const landline = await submit(facilityId, at(0), '', { smsOptIn: true, phone: '03-1234-5678' })
                expect(landline.errors?.[0]).toMatchObject({
                    field: 'phone',
                    errorCode: ErrorCode.SMS_PHONE_NOT_MOBILE
                })
                expect(await bookingService.getAvailableBookingStarts(facilityId, at(-60), at(180), 60))
                    .toContain(at(0))

                const smsOnly = await submit(facilityId, at(0), '', { smsOptIn: true })
                expect(smsOnly.hasErrors).toBe(false)
                createdSubmissionIds.push(smsOnly.data.id)
                // With no email, the text is the patient's receipt and carries the manage link.
                expect(smsOnly.data.status).toBe(BookingSubmissionStatus.Notified)
                const [receipt] = textsFor(smsOnly.data.id)
                expect(receipt).toContain('We received your request')
                expect(receipt).toContain(`/manage#${smsOnly.data.manageToken}`)
                expect(receipt).not.toContain(patient.fullName)

                const emailOnly = await submit(facilityId, at(60), otherEmail())
                expect(emailOnly.hasErrors).toBe(false)
                createdSubmissionIds.push(emailOnly.data.id)
                expect(textsFor(emailOnly.data.id)).toEqual([])

                const declined = await appointmentService.updateAppointmentStatus(
                    {
                        appointmentId: smsOnly.data.appointmentId!,
                        status: BookingAppointmentStatus.Declined,
                        reason: 'Fully booked that day'
                    },
                    adminOwner,
                    'test|staff'
                )
                expect(declined.hasErrors).toBe(false)
                const [, answer] = textsFor(smsOnly.data.id)
                expect(answer).toContain('Your appointment request was declined')
                expect(answer).toContain('Note from the clinic: Fully booked that day')
                // Neither text, its manage link, nor the number reaches the log.
                const logged = JSON.stringify(info.mock.calls)
                expect(logged).not.toContain(smsOnly.data.manageToken)
                expect(logged).not.toContain(patient.phone.slice(1).replaceAll('-', ''))
                expect(logged).not.toContain('Fully booked that day')
            } finally {
                sms.mockRestore()
                info.mockRestore()
                await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, adminWithNoClinic)
            }
        })

        it('caps open SMS requests per phone number at a clinic, in any spelling of the number', async () => {
            const facilityId = sharedFacilityIds[0]!
            const at = (minutes: number) => iso(8 * 24 * 60 + minutes)
            const window = await availabilityService.createClinicAvailabilityWindow(
                { clinicSiteId: facilityId, startsAt: at(0), endsAt: at(300) },
                'test|staff',
                adminOwner
            )
            expect(window.hasErrors).toBe(false)
            // One mobile, written domestic and international, so the cap cannot be dodged by spelling.
            const phone = faker.helpers.fromRegExp(/090-[1-9][0-9]{3}-[0-9]{4}/)
            const international = `+81 ${phone.slice(1)}`
            // The trunk 0 kept after +81 is a spelling toSmsE164 accepts too.
            const spellings = [`+81 ${phone}`, international, phone.replaceAll('-', '')]
            // The default phone field takes a number with one full-width digit; it still counts as the same number.
            const lastDigit = Number(phone.slice(-1))
            const mixedWidth = `${phone.slice(0, -1)}${String.fromCharCode(0xff10 + lastDigit)}`

            try {
                await clinicAccessService.setBookingSms({ facilityId, offersSms: true }, adminWithNoClinic)
                for (const [index, spelling] of spellings.slice(0, MAX_OPEN_SMS_REQUESTS_PER_PHONE).entries()) {
                    const held = await submit(facilityId, at(index * 60), '', { smsOptIn: true, phone: spelling })
                    expect(held.hasErrors).toBe(false)
                    createdSubmissionIds.push(held.data.id)
                }
                const over = await submit(facilityId, at(240), '', { smsOptIn: true, phone: mixedWidth })
                expect(over.errors?.[0]).toMatchObject({ field: 'smsOptIn', errorCode: ErrorCode.SMS_LIMIT_REACHED })
                expect(await bookingService.getAvailableBookingStarts(facilityId, at(180), at(300), 60))
                    .toContain(at(240))

                // Another number, or email without SMS, still books.
                const otherPhone = await submit(facilityId, at(240), '', { smsOptIn: true })
                expect(otherPhone.hasErrors).toBe(false)
                createdSubmissionIds.push(otherPhone.data.id)
            } finally {
                await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, adminWithNoClinic)
            }
        })

        it('stops taking SMS requests once every clinic\'s budget for the hour or day is spent', async () => {
            // Earlier tests sent codes in the last hour.
            expect(await smsRequestBudgetSpent(db, new Date(), { hour: 1, day: 10_000 })).toBe(true)
            expect(await smsRequestBudgetSpent(db, new Date(), { hour: 10_000, day: 1 })).toBe(true)
            expect(await smsRequestBudgetSpent(db, new Date(), { hour: 10_000, day: 10_000 })).toBe(false)
            // Two days on, none of them count.
            const later = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
            expect(await smsRequestBudgetSpent(db, later, { hour: 1, day: 1 })).toBe(false)
        })

        describe('the code that confirms the number', () => {
            // The shared facility exists once the setup file has run.
            let facilityId = ''
            const at = (minutes: number) => iso(9 * 24 * 60 + minutes)
            const mobile = () => faker.helpers.fromRegExp(/080-[1-9][0-9]{3}-[0-9]{4}/)
            const e164Of = (phone: string) => `+81${phone.slice(1).replaceAll('-', '')}`
            const requestCode = (phone: string) => bookingSmsCodeService.requestBookingSmsCode({
                clinicSiteId: facilityId,
                phone,
                locale: 'en-US',
                confirmedInJapan: true
            })

            beforeAll(async () => {
                facilityId = sharedFacilityIds[0]!
                await clinicAccessService.setBookingSms({ facilityId, offersSms: true }, adminWithNoClinic)
                const window = await availabilityService.createClinicAvailabilityWindow(
                    { clinicSiteId: facilityId, startsAt: at(0), endsAt: at(480) },
                    'test|staff',
                    adminOwner
                )
                expect(window.hasErrors).toBe(false)
            })
            afterAll(async () => {
                await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, adminWithNoClinic)
            })

            it('texts six digits to the mobile, stores only their hash, and logs neither', async () => {
                const phone = mobile()
                const sms = vi.spyOn(notifications, 'sendBookingSms')
                const info = vi.spyOn(logger, 'info')
                try {
                    const sent = await requestCode(phone)
                    expect(sent.hasErrors).toBe(false)
                    const [text] = sms.mock.calls.map(([input]) => input)
                    expect(text?.to).toBe(e164Of(phone))
                    expect(text?.bookingId).toBe(sent.data.verificationId)
                    const code = /[0-9]{6}/.exec(text?.body ?? '')?.[0] ?? ''
                    expect(code).toMatch(/^[0-9]{6}$/)
                    // The text names no clinic, so a wrong number learns nothing about the visit.
                    expect(text?.body).not.toContain('Clinic')
                    expect(new Date(sent.data.expiresAt).getTime()).toBeGreaterThan(Date.now())

                    const row = await db.selectFrom('booking_sms_verifications').selectAll()
                        .where('id', '=', sent.data.verificationId).executeTakeFirstOrThrow()
                    expect(row.phone).toBe(e164Of(phone))
                    expect(row.code_hash).not.toContain(code)
                    const logged = JSON.stringify(info.mock.calls)
                    expect(logged).not.toContain(code)
                    expect(logged).not.toContain(phone.slice(1).replaceAll('-', ''))
                } finally {
                    sms.mockRestore()
                    info.mockRestore()
                }
            })

            it('refuses a landline, a clinic without SMS, and a visitor not in Japan', async () => {
                const landline = await requestCode('03-1234-5678')
                expect(landline.errors?.[0]?.errorCode).toBe(ErrorCode.SMS_PHONE_NOT_MOBILE)
                const notInJapan = await bookingSmsCodeService.requestBookingSmsCode({
                    clinicSiteId: facilityId, phone: mobile(), locale: 'en-US', confirmedInJapan: false
                })
                expect(notInJapan.errors?.[0]).toMatchObject({ field: 'confirmedInJapan' })
                await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, adminWithNoClinic)
                try {
                    const off = await requestCode(mobile())
                    expect(off.errors?.[0]?.errorCode).toBe(ErrorCode.SMS_NOT_OFFERED)
                } finally {
                    await clinicAccessService.setBookingSms({ facilityId, offersSms: true }, adminWithNoClinic)
                }
            })

            it('sends one number at most three codes an hour, however it is written', async () => {
                const phone = mobile()
                for (const spelling of [phone, e164Of(phone), phone.replaceAll('-', '')]) {
                    expect((await requestCode(spelling)).hasErrors).toBe(false)
                }
                const fourth = await requestCode(`+81 ${phone.slice(1)}`)
                expect(fourth.errors?.[0]).toMatchObject({ field: 'smsOptIn', errorCode: ErrorCode.SMS_LIMIT_REACHED })
            })

            it('takes an SMS request only with the right code for that number, once', async () => {
                const phone = mobile()
                const verification = await codeFor(facilityId, e164Of(phone))
                const sms = { smsOptIn: true, phone }

                const missing = await submit(facilityId, at(0), '', { ...sms, smsVerificationId: '' })
                expect(missing.errors?.[0]).toMatchObject({ field: 'smsCode', errorCode: ErrorCode.SMS_CODE_REQUIRED })
                const wrongDigit = (Number(verification.smsCode.slice(-1)) + 1) % 10
                const wrong = await submit(facilityId, at(0), '', {
                    ...sms, ...verification, smsCode: `${verification.smsCode.slice(0, -1)}${wrongDigit}`
                })
                expect(wrong.errors?.[0]?.errorCode).toBe(ErrorCode.SMS_CODE_INVALID)
                // The code went to another number.
                const otherNumber = await submit(facilityId, at(0), '', { ...sms, ...verification, phone: mobile() })
                expect(otherNumber.errors?.[0]?.errorCode).toBe(ErrorCode.SMS_CODE_INVALID)

                // Full-width digits, as a Japanese keyboard types them, are the same code.
                const fullWidth = verification.smsCode.replace(/[0-9]/g, digit => String.fromCharCode(0xff10 + Number(digit)))
                const booked = await submit(facilityId, at(0), '', { ...sms, ...verification, smsCode: fullWidth })
                expect(booked.hasErrors).toBe(false)
                createdSubmissionIds.push(booked.data.id)

                const again = await submit(facilityId, at(60), '', { ...sms, ...verification })
                expect(again.errors?.[0]?.errorCode).toBe(ErrorCode.SMS_CODE_EXPIRED)
            })

            it('keeps a code for another try when the request is refused for another reason', async () => {
                const phone = mobile()
                const verification = await codeFor(facilityId, e164Of(phone))
                // Another patient takes the time first, so the request is refused after the code is checked.
                const taken = await submit(facilityId, at(240), otherEmail())
                expect(taken.hasErrors).toBe(false)
                createdSubmissionIds.push(taken.data.id)
                const refused = await submit(facilityId, at(240), '', { smsOptIn: true, phone, ...verification })
                expect(refused.errors?.[0]?.field).toBe('startsAt')
                const booked = await submit(facilityId, at(300), '', { smsOptIn: true, phone, ...verification })
                expect(booked.hasErrors).toBe(false)
                createdSubmissionIds.push(booked.data.id)
            })

            it('refuses a code past its time or after five tries, even when it is right', async () => {
                const phone = mobile()
                const stale = await createSmsVerification({
                    facilityId,
                    e164: e164Of(phone),
                    code: '123456',
                    now: new Date(Date.now() - (SMS_CODE_TTL_MINUTES + 1) * 60 * 1000)
                })
                const late = await submit(facilityId, at(180), '', {
                    smsOptIn: true, phone, smsVerificationId: stale.id, smsCode: '123456'
                })
                expect(late.errors?.[0]?.errorCode).toBe(ErrorCode.SMS_CODE_EXPIRED)

                const verification = await codeFor(facilityId, e164Of(phone))
                const wrongCode = verification.smsCode === '000000' ? '111111' : '000000'
                for (let attempt = 0; attempt < MAX_SMS_CODE_ATTEMPTS; attempt++) {
                    await submit(facilityId, at(180), '', { smsOptIn: true, phone, ...verification, smsCode: wrongCode })
                }
                const sixth = await submit(facilityId, at(180), '', { smsOptIn: true, phone, ...verification })
                expect(sixth.errors?.[0]?.errorCode).toBe(ErrorCode.SMS_CODE_EXPIRED)
            })

            it('will not use a code once its time is up, even when it passed the check before', async () => {
                const madeAt = new Date()
                const { id } = await createSmsVerification({
                    facilityId,
                    e164: e164Of(mobile()),
                    code: generateSmsCode(),
                    now: madeAt
                })
                const afterExpiry = new Date(madeAt.getTime() + (SMS_CODE_TTL_MINUTES * 60 + 1) * 1000)
                const useAt = (now: Date) => db.transaction()
                    .execute(transaction => useSmsVerification(id, now, transaction))
                expect(await useAt(afterExpiry)).toBe(false)
                expect(await useAt(new Date(madeAt.getTime() + 60 * 1000))).toBe(true)
            })

            it('deletes codes and their numbers a day after they were made', async () => {
                const phone = e164Of(mobile())
                const old = await createSmsVerification({
                    facilityId,
                    e164: phone,
                    code: generateSmsCode(),
                    now: new Date(Date.now() - (SMS_VERIFICATION_RETENTION_HOURS + 1) * 60 * 60 * 1000)
                })
                const fresh = await codeFor(facilityId, phone)
                const dryRun = await purgeSmsVerifications({ write: false })
                expect(dryRun.smsCodesDeleted).toBeGreaterThanOrEqual(1)
                await purgeSmsVerifications({ write: true })
                const left = await db.selectFrom('booking_sms_verifications').select('id')
                    .where('id', 'in', [old.id, fresh.smsVerificationId]).execute()
                expect(left.map(row => row.id)).toEqual([fresh.smsVerificationId])
            })
        })

        it('takes a request with no email only when the patient asks for SMS at a clinic that offers it (#206)', async () => {
            const facilityId = sharedFacilityIds[0]!
            const at = (minutes: number) => iso(6 * 24 * 60 + minutes)
            const window = await availabilityService.createClinicAvailabilityWindow(
                { clinicSiteId: facilityId, startsAt: at(0), endsAt: at(120) },
                'test|staff',
                adminOwner
            )
            expect(window.hasErrors).toBe(false)
            const storedRequest = (id: string) => db.selectFrom('booking_submissions')
                .select(['sms_opt_in', 'answers'])
                .where('id', '=', id)
                .executeTakeFirstOrThrow()
            const answersOf = (row: { answers: unknown }): Record<string, string> =>
                (typeof row.answers === 'string' ? JSON.parse(row.answers) : row.answers) as Record<string, string>

            // SMS off: no email is refused, and a hand-made SMS request is refused too.
            const noEmail = await submit(facilityId, at(0), '')
            expect(noEmail.errors?.[0]?.field).toBe('email')
            const smsWhenOff = await submit(facilityId, at(0), '', { smsOptIn: true })
            expect(smsWhenOff.errors?.[0]).toMatchObject({ field: 'smsOptIn', errorCode: ErrorCode.SMS_NOT_OFFERED })
            expect(await bookingService.getAvailableBookingStarts(facilityId, at(-60), at(180), 60)).toContain(at(0))

            try {
                await clinicAccessService.setBookingSms({ facilityId, offersSms: true }, adminWithNoClinic)
                // Without the box ticked, email is still required.
                expect((await submit(facilityId, at(0), '')).errors?.[0]?.field).toBe('email')

                // SMS only: no email at all.
                const smsOnly = await submit(facilityId, at(0), '', { smsOptIn: true })
                expect(smsOnly.hasErrors).toBe(false)
                createdSubmissionIds.push(smsOnly.data.id)
                const smsOnlyRow = await storedRequest(smsOnly.data.id)
                expect(smsOnlyRow.sms_opt_in).toBe(true)
                expect(answersOf(smsOnlyRow).email).toBeUndefined()
                // An SMS request keeps the number texted, in E.164.
                expect(answersOf(smsOnlyRow).phone).toBe(`+81${patient.phone.slice(1).replaceAll('-', '')}`)
                const detail = await staffBookingService.getBookingSubmissionDetail(smsOnly.data.id, adminOwner)
                expect(detail?.smsOptIn).toBe(true)

                // SMS and email: the email is kept, so messages can go to both.
                const bothEmail = otherEmail()
                const both = await submit(facilityId, at(60), bothEmail, { smsOptIn: true })
                expect(both.hasErrors).toBe(false)
                createdSubmissionIds.push(both.data.id)
                const bothRow = await storedRequest(both.data.id)
                expect(bothRow.sms_opt_in).toBe(true)
                expect(answersOf(bothRow).email).toBe(bothEmail)
            } finally {
                await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, adminWithNoClinic)
            }
        })
    })

    it('lets an owner invite staff but not another owner', async () => {
        const facilityId = sharedFacilityIds[0]!
        const owner: BookingAccess = {
            isAdmin: false,
            memberships: new Map([[facilityId, MEMBERSHIP_ROLE.OWNER]])
        }

        const staffEmail = faker.internet.exampleEmail().toLowerCase()
        const staff = await clinicAccessService.inviteClinicMember(
            { facilityId, email: staffEmail.toUpperCase(), role: ClinicMemberRole.Staff },
            owner,
            'test|owner'
        )
        expect(staff.data.email).toBe(staffEmail)
        expect(staff.data.claimed).toBe(false)

        const promoted = await clinicAccessService.inviteClinicMember(
            { facilityId, email: faker.internet.exampleEmail(), role: ClinicMemberRole.Owner },
            owner,
            'test|owner'
        )
        expect(promoted.hasErrors).toBe(true)

        const members = await clinicAccessService.listClinicMembers(facilityId, owner)
        expect(members.map(member => member.email)).toEqual([staffEmail])
        expect(await clinicAccessService.listClinicMembers(facilityId, outsider)).toEqual([])
    })

    it('lets an admin with no membership set up the clinic but read none of its bookings (#192)', async () => {
        const facilityId = sharedFacilityIds[0]!
        const admin = adminWithNoClinic
        const submission = await db.selectFrom('booking_submissions').select('id')
            .where('facility_id', '=', facilityId).executeTakeFirstOrThrow()
        const upload = await db.selectFrom('booking_uploads').select('id')
            .where('facility_id', '=', facilityId).executeTakeFirst()

        const clinic = await clinicAccessService.getBookingClinic(facilityId, admin)
        expect(clinic).toMatchObject({
            facilityId,
            role: null,
            isAdmin: true,
            requestedCount: 0
        })
        const listed = await clinicAccessService.listAllBookingClinics(admin)
        expect(listed.map(item => item.facilityId)).toContain(facilityId)
        expect(await clinicAccessService.getBookingSettings(facilityId, admin)).not.toBeNull()
        expect((await clinicAccessService.listClinicMembers(facilityId, admin)).length).toBeGreaterThan(0)

        expect(await staffBookingService.searchBookingSubmissions({ facilityId }, admin)).toEqual([])
        expect(await staffBookingService.searchBookingSubmissions({}, admin)).toEqual([])
        expect(await staffBookingService.countBookingSubmissions({}, admin)).toBe(0)
        expect(await staffBookingService.getBookingSubmissionDetail(submission.id, admin)).toBeNull()
        expect(await appointmentService.listClinicAppointments(facilityId, iso(-60), iso(180), admin)).toEqual([])
        expect(await availabilityService.listClinicWeeklyHours(facilityId, admin)).toEqual([])
        expect(await interpreterService.listClinicInterpreters(facilityId, admin)).toEqual([])
        expect((await bookingExportService.listBookingExportColumns(facilityId, admin)).hasErrors).toBe(true)
        if (upload !== undefined) {
            const download = await staffBookingService.createStaffBookingDownloadUrl(
                upload.id,
                'http://127.0.0.1:4000',
                admin
            )
            expect(download.hasErrors).toBe(true)
        }
        expect((await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [30],
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID]
        }, admin)).errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)
    })
})
