import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ensureBookingPlan } from '../src/listing/bookingPlans.js'
import { faker } from '@faker-js/faker'
import { BookingAppointmentStatus, BookingPaymentMethod } from '@findadoc/graphql'
import { db } from '../src/kyselyClient.js'
import { MEMBERSHIP_ROLE, type BookingAccess } from '../src/booking/access.js'
import { DEFAULT_BOOKING_FORM_ID, SHOWCASE_BOOKING_FORM_ID } from '../src/booking/formDefinitions.js'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '../src/booking/lifecycle.js'
import { newPatientToken } from '../src/booking/links.js'
import * as notifications from '../src/booking/notifications.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { ErrorCode } from '../src/result.js'
import * as appointmentService from '../src/services/appointmentService.js'
import * as availabilityService from '../src/services/availabilityService.js'
import * as bookingService from '../src/services/bookingService.js'
import * as clinicAccessService from '../src/services/clinicAccessService.js'
import * as facilityService from '../src/services/facilityService.js'
import * as staffBookingService from '../src/services/staffBookingService.js'
import { asJsonb } from '../utils/dbUtils.js'
import { fakePatient, patientAnswers } from './fixtures/fakePatient.js'

// An admin who is also the clinic owner of the clinics under test. Being an admin alone reads no booking.
const adminOwner: BookingAccess = { isAdmin: true, memberships: new Map() }
const memberOf = (facilityId: string, role: 'owner' | 'staff'): BookingAccess => ({
    isAdmin: false,
    memberships: new Map([[facilityId, role]])
})

const day = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
day.setUTCHours(1, 0, 0, 0)
const iso = (minutes: number) => new Date(day.getTime() + minutes * 60 * 1000).toISOString()

describe('pending payment bookings', () => {
    let facilityId = ''
    let otherFacilityId = ''

    beforeAll(async () => {
        for (const assign of [(id: string) => { facilityId = id }, (id: string) => { otherFacilityId = id }]) {
            const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), 'test|moderator')
            expect(created.hasErrors).toBe(false)
            assign(created.data.id)
            adminOwner.memberships.set(created.data.id, MEMBERSHIP_ROLE.OWNER)
        }
        // An admin sets the clinic up for booking with a plan (docs/listing-claims.md).
        await ensureBookingPlan(facilityId, null)
        const settings = await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [30],
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID, SHOWCASE_BOOKING_FORM_ID]
        }, adminOwner)
        expect(settings.hasErrors).toBe(false)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    afterAll(async () => {
        for (const id of [facilityId, otherFacilityId]) {
            await db.deleteFrom('booking_appointments').where('facility_id', '=', id).execute()
            await db.deleteFrom('booking_submissions').where('facility_id', '=', id).execute()
            await db.deleteFrom('clinic_availability_windows').where('facility_id', '=', id).execute()
            await db.deleteFrom('booking_settings').where('facility_id', '=', id).execute()
            await db.deleteFrom('booking_payment_settings').where('facility_id', '=', id).execute()
            await db.deleteFrom('facilities').where('id', '=', id).execute()
        }
    })

    /** A stored online consult request, as submitBooking would leave it, without the upload round trip. */
    async function storeConsult(
        minutes: number,
        status: AppointmentStatus,
        overrides: Record<string, string> = {},
        target = facilityId
    ): Promise<{ submissionId: string, appointmentId: string, token: string }> {
        const answers = {
            ...fakePatient(),
            pastIllnesses: faker.lorem.sentence(),
            addressInJapan: faker.location.streetAddress(),
            consultationLanguage: 'ne',
            paymentMethod: 'bankTransfer',
            ...overrides
        }
        const patientToken = newPatientToken()
        const submission = await db.insertInto('booking_submissions')
            .values({
                facility_id: target,
                clinic_site_id: null,
                form_definition_id: SHOWCASE_BOOKING_FORM_ID,
                form_version: 4,
                locale: 'en-US',
                answers: asJsonb(answers),
                status: 'received',
                cancel_token_hash: patientToken.hash
            })
            .returning('id')
            .executeTakeFirstOrThrow()
        const appointment = await db.insertInto('booking_appointments')
            .values({
                facility_id: target,
                clinic_site_id: null,
                booking_submission_id: submission.id,
                starts_at: iso(minutes),
                ends_at: iso(minutes + 30),
                duration_minutes: 30,
                status
            })
            .returning('id')
            .executeTakeFirstOrThrow()
        return { submissionId: submission.id, appointmentId: appointment.id, token: patientToken.token }
    }

    it('lets the database store pending_payment and holds its slot', async () => {
        await availabilityService.createClinicAvailabilityWindow(
            { clinicSiteId: facilityId, startsAt: iso(0), endsAt: iso(60) },
            'test|staff',
            adminOwner
        )
        await storeConsult(0, APPOINTMENT_STATUS.PENDING_PAYMENT)

        const starts = await bookingService.getAvailableBookingStarts(facilityId, iso(0), iso(60), 30)
        expect(starts).toEqual([iso(30)])
    })

    it('counts pending payment in the clinic badge', async () => {
        const clinic = await clinicAccessService.getBookingClinic(facilityId, adminOwner)
        expect(clinic?.requestedCount).toBeGreaterThanOrEqual(1)
    })

    it('shows the payment method on the list and the detail, and filters on pending payment', async () => {
        const { submissionId } = await storeConsult(120, APPOINTMENT_STATUS.PENDING_PAYMENT, { paymentMethod: 'payPay' })
        await storeConsult(180, APPOINTMENT_STATUS.CONFIRMED)

        const pending = await staffBookingService.searchBookingSubmissions(
            { facilityId, appointmentStatus: BookingAppointmentStatus.PendingPayment },
            memberOf(facilityId, MEMBERSHIP_ROLE.STAFF)
        )
        expect(pending.length).toBeGreaterThanOrEqual(2)
        expect(pending.every(row => row.appointmentStatus === BookingAppointmentStatus.PendingPayment)).toBe(true)
        expect(pending.find(row => row.id === submissionId)?.paymentMethod).toBe(BookingPaymentMethod.PayPay)

        const detail = await staffBookingService.getBookingSubmissionDetail(submissionId, adminOwner)
        expect(detail?.paymentMethod).toBe(BookingPaymentMethod.PayPay)
    })

    it('moves pending payment to confirmed and back to pending payment', async () => {
        const { appointmentId } = await storeConsult(240, APPOINTMENT_STATUS.PENDING_PAYMENT)
        const staff = memberOf(facilityId, MEMBERSHIP_ROLE.STAFF)

        const confirmed = await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            staff,
            'test|staff'
        )
        expect(confirmed.data?.status).toBe(BookingAppointmentStatus.Confirmed)

        const unpaid = await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.PendingPayment },
            staff,
            'test|staff'
        )
        expect(unpaid.hasErrors).toBe(false)
        expect(unpaid.data.status).toBe(BookingAppointmentStatus.PendingPayment)
    })

    it('sends the patient no email when a confirmed visit is marked unpaid, but does on confirm', async () => {
        const { appointmentId } = await storeConsult(270, APPOINTMENT_STATUS.CONFIRMED)
        const notice = vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)

        const unpaid = await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.PendingPayment },
            adminOwner,
            'test|staff'
        )
        expect(unpaid.hasErrors).toBe(false)
        expect(notice).not.toHaveBeenCalled()

        const confirmed = await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            adminOwner,
            'test|staff'
        )
        expect(confirmed.hasErrors).toBe(false)
        expect(notice).toHaveBeenCalledTimes(1)
    })

    it('refuses a move to pending payment from a request, and from another clinic', async () => {
        const request = await storeConsult(300, APPOINTMENT_STATUS.REQUESTED)
        const refused = await appointmentService.updateAppointmentStatus(
            { appointmentId: request.appointmentId, status: BookingAppointmentStatus.PendingPayment },
            adminOwner,
            'test|staff'
        )
        expect(refused.hasErrors).toBe(true)

        const confirmed = await storeConsult(330, APPOINTMENT_STATUS.CONFIRMED)
        const outsider = await appointmentService.updateAppointmentStatus(
            { appointmentId: confirmed.appointmentId, status: BookingAppointmentStatus.PendingPayment },
            memberOf(otherFacilityId, MEMBERSHIP_ROLE.OWNER),
            'test|outsider'
        )
        expect(outsider.errors?.[0]?.errorCode).toBe(ErrorCode.NOT_FOUND)
    })

    it('counts pending payment toward the open-request limit for one email', async () => {
        const email = faker.internet.exampleEmail().toLowerCase()
        for (const minutes of [360, 390, 420]) {
            await storeConsult(minutes, APPOINTMENT_STATUS.PENDING_PAYMENT, { email })
        }
        await availabilityService.createClinicAvailabilityWindow(
            { clinicSiteId: facilityId, startsAt: iso(480), endsAt: iso(510) },
            'test|staff',
            adminOwner
        )
        const refused = await bookingService.submitBooking({
            clinicSiteId: facilityId,
            formDefinitionId: DEFAULT_BOOKING_FORM_ID,
            formVersion: 1,
            locale: 'en-US',
            // The same email in another case is the same sender.
            answers: patientAnswers({ ...fakePatient(), email: email.toUpperCase() }),
            startsAt: iso(480),
            durationMinutes: 30,
            confirmedInJapan: true,
            healthDataConsent: true
        })
        expect(refused.errors?.[0]?.errorCode).toBe(ErrorCode.OPEN_REQUEST_LIMIT)
    })

    it('starts a request on the standard form as requested', async () => {
        const submitted = await bookingService.submitBooking({
            clinicSiteId: facilityId,
            formDefinitionId: DEFAULT_BOOKING_FORM_ID,
            formVersion: 1,
            locale: 'en-US',
            answers: patientAnswers(fakePatient()),
            startsAt: iso(480),
            durationMinutes: 30,
            confirmedInJapan: true,
            healthDataConsent: true
        })
        expect(submitted.hasErrors).toBe(false)
        expect(submitted.data.appointmentStatus).toBe(BookingAppointmentStatus.Requested)
    })

    describe('the manage page while payment is pending', () => {
        const bank = {
            bank_name: faker.company.name(),
            bank_branch: faker.location.city(),
            bank_account_number: faker.string.numeric(7),
            bank_account_holder: faker.person.lastName()
        }
        const cardUrl = faker.internet.url({ protocol: 'https' })

        beforeAll(async () => {
            await db.insertInto('booking_payment_settings')
                .values({
                    facility_id: facilityId,
                    card_mode: 'fixed_link',
                    card_url: cardUrl,
                    ...bank,
                    bank_account_type: 'ordinary',
                    fee_jpy: 5000
                })
                .onConflict(conflict => conflict.column('facility_id').doUpdateSet({ card_url: cardUrl, fee_jpy: 5000 }))
                .execute()
        })

        it('gives the bank account for a bank transfer, and nothing for another method', async () => {
            const { token } = await storeConsult(540, APPOINTMENT_STATUS.PENDING_PAYMENT)

            const payment = (await appointmentService.getPatientBooking(token))?.payment
            expect(payment).toEqual({
                method: BookingPaymentMethod.BankTransfer,
                feeJpy: 5000,
                cardUrl: null,
                cardSentByStaff: false,
                bank: {
                    bankName: bank.bank_name,
                    bankBranch: bank.bank_branch,
                    accountType: 'ORDINARY',
                    accountNumber: bank.bank_account_number,
                    accountHolder: bank.bank_account_holder
                },
                payPayQrDataUrl: null
            })
        })

        it('gives the card link for a credit card visit', async () => {
            const { token } = await storeConsult(600, APPOINTMENT_STATUS.PENDING_PAYMENT, { paymentMethod: 'creditCard' })

            const payment = (await appointmentService.getPatientBooking(token))?.payment
            expect(payment?.method).toBe(BookingPaymentMethod.CreditCard)
            expect(payment?.cardUrl).toBe(cardUrl)
            expect(payment?.bank).toBeNull()
        })

        it('shows no payment once the visit is confirmed', async () => {
            const { token } = await storeConsult(660, APPOINTMENT_STATUS.CONFIRMED)

            expect((await appointmentService.getPatientBooking(token))?.payment).toBeNull()
        })
    })
})
