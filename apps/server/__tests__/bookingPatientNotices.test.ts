import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { faker } from '@faker-js/faker'
import { SESv2Client } from '@aws-sdk/client-sesv2'
import { BookingAppointmentStatus } from '@findadoc/graphql'
import { db } from '../src/kyselyClient.js'
import { logger } from '../src/logger.js'
import { MEMBERSHIP_ROLE, type BookingAccess } from '../src/booking/access.js'
import { DEFAULT_BOOKING_FORM_ID } from '../src/booking/formDefinitions.js'
import { APPOINTMENT_STATUS } from '../src/booking/lifecycle.js'
import { newPatientToken } from '../src/booking/links.js'
import * as notifications from '../src/booking/notifications.js'
import {
    MAX_PATIENT_NOTICE_ATTEMPTS,
    PATIENT_NOTICE_RETENTION_HOURS,
    PATIENT_NOTICE_SEND_BUDGET_MS,
    deliverPatientNotices,
    patientNoticeBackoffMs,
    purgePatientNotices
} from '../src/booking/patientNotices.js'
import { SES_SEND_TIMEOUT_MS } from '../src/email/sesClient.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import * as appointmentService from '../src/services/appointmentService.js'
import * as facilityService from '../src/services/facilityService.js'
import { asJsonb } from '../utils/dbUtils.js'
import { fakePatient } from './fixtures/fakePatient.js'

const HOUR_MS = 60 * 60 * 1000
const day = new Date(Date.now() + 21 * 24 * HOUR_MS)
day.setUTCHours(1, 0, 0, 0)
const iso = (minutes: number) => new Date(day.getTime() + minutes * 60 * 1000).toISOString()
// A Japanese mobile in E.164, the form an SMS request stores. 090-0 is not a mobile range.
const e164 = () => `+8190${faker.helpers.fromRegExp(/[1-9][0-9]{7}/)}`

describe('patient notice outbox', () => {
    let facilityId = ''
    let owner: BookingAccess

    beforeAll(async () => {
        // Patients get texts only while SMS is on for the API.
        process.env.SMS_ENABLED = 'true'
        const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), 'test|moderator')
        expect(created.hasErrors).toBe(false)
        facilityId = created.data.id
        owner = { isAdmin: false, memberships: new Map([[facilityId, MEMBERSHIP_ROLE.OWNER]]) }
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    afterAll(async () => {
        delete process.env.SMS_ENABLED
        await db.deleteFrom('booking_appointments').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_submissions').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('facilities').where('id', '=', facilityId).execute()
    })

    /** A requested visit whose patient asked for SMS, confirmed the number, and gave an email. */
    async function storeRequest(minutes: number, phone = e164(), verified = true) {
        const patient = { ...fakePatient(), phone }
        const patientToken = newPatientToken()
        const submission = await db.insertInto('booking_submissions')
            .values({
                facility_id: facilityId,
                clinic_site_id: null,
                form_definition_id: DEFAULT_BOOKING_FORM_ID,
                form_version: 1,
                locale: 'en-US',
                answers: asJsonb(patient),
                status: 'received',
                sms_opt_in: true,
                sms_verified_at: verified ? new Date().toISOString() : null,
                cancel_token_hash: patientToken.hash
            })
            .returning('id')
            .executeTakeFirstOrThrow()
        const appointment = await db.insertInto('booking_appointments')
            .values({
                facility_id: facilityId,
                clinic_site_id: null,
                booking_submission_id: submission.id,
                starts_at: iso(minutes),
                ends_at: iso(minutes + 30),
                duration_minutes: 30,
                status: APPOINTMENT_STATUS.REQUESTED
            })
            .returning('id')
            .executeTakeFirstOrThrow()
        return { bookingId: submission.id, appointmentId: appointment.id, patient, token: patientToken.token }
    }

    const waiting = (bookingId: string) => db.selectFrom('booking_patient_notices')
        .selectAll()
        .where('booking_submission_id', '=', bookingId)
        .orderBy('channel')
        .execute()

    it('keeps a decline notice whose text failed, and sends it on the next run after the answers are gone', async () => {
        const { bookingId, appointmentId, patient } = await storeRequest(0)
        const note = faker.lorem.sentence()
        const sms = vi.spyOn(notifications, 'sendBookingSms').mockResolvedValueOnce(false)

        const declined = await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Declined, reason: note },
            owner,
            'test|staff'
        )
        expect(declined.hasErrors).toBe(false)
        const submission = await db.selectFrom('booking_submissions').select('answers')
            .where('id', '=', bookingId).executeTakeFirstOrThrow()
        expect(JSON.stringify(submission.answers)).not.toContain(patient.email)
        // The email went out and was deleted; the text waits, with its number and the note.
        const [text] = await waiting(bookingId)
        expect(await waiting(bookingId)).toHaveLength(1)
        expect(text).toMatchObject({ channel: 'sms', destination: patient.phone, attempts: 1 })

        const later = new Date(Date.now() + patientNoticeBackoffMs(1) + 1000)
        await deliverPatientNotices({ bookingId, now: later })
        expect(await waiting(bookingId)).toEqual([])
        const [retry] = sms.mock.calls.at(-1) ?? []
        expect(retry).toMatchObject({ to: patient.phone, bookingId })
        expect(retry?.body).toContain(`Note from the clinic: ${note}`)
    })

    it('replaces an unsent confirmation with the cancellation that follows it', async () => {
        const { bookingId, appointmentId } = await storeRequest(60)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)

        for (const status of [BookingAppointmentStatus.Confirmed, BookingAppointmentStatus.Cancelled]) {
            const changed = await appointmentService.updateAppointmentStatus({ appointmentId, status }, owner, 'test|staff')
            expect(changed.hasErrors).toBe(false)
        }

        const rows = await waiting(bookingId)
        expect(rows.map(row => row.channel)).toEqual(['email', 'sms'])
        for (const row of rows) {
            const message = JSON.stringify(row.message)
            expect(message).toContain('cancelled')
            expect(message).not.toContain('is confirmed')
        }
        await db.deleteFrom('booking_patient_notices').where('booking_submission_id', '=', bookingId).execute()
    })

    it('drops an unsent confirmation when the patient cancels from the manage link', async () => {
        const { bookingId, appointmentId, token } = await storeRequest(30)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        expect(await waiting(bookingId)).toHaveLength(2)

        const cancelled = await appointmentService.cancelBookingByToken({ token })
        expect(cancelled.hasErrors).toBe(false)
        expect(await waiting(bookingId)).toEqual([])
    })

    it('makes a cancellation during a confirmation send wait, then sends it after', async () => {
        const { bookingId, appointmentId } = await storeRequest(210)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        vi.restoreAllMocks()
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)
        let release: () => void = () => undefined
        const held = new Promise<boolean>(resolve => {
            release = () => resolve(true)
        })
        const sms = vi.spyOn(notifications, 'sendBookingSms').mockReturnValueOnce(held).mockResolvedValue(true)

        const retry = deliverPatientNotices({ bookingId, now: new Date(Date.now() + HOUR_MS) })
        await vi.waitFor(() => expect(sms).toHaveBeenCalledTimes(1))
        const cancel = appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Cancelled },
            owner,
            'test|staff'
        )
        // The cancel blocks on the row being sent, so its own text cannot go out first.
        await new Promise(resolve => setTimeout(resolve, 300))
        expect(sms).toHaveBeenCalledTimes(1)
        release()
        await retry
        expect((await cancel).hasErrors).toBe(false)

        const bodies = sms.mock.calls.map(([input]) => input.body)
        expect(bodies).toHaveLength(2)
        expect(bodies[0]).toContain('confirmed')
        expect(bodies[1]).toContain('cancelled')
        expect(await waiting(bookingId)).toEqual([])
    })

    it('holds texts without using a try while SMS is off, and still sends email', async () => {
        const { bookingId, appointmentId } = await storeRequest(90)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        vi.restoreAllMocks()
        const sms = vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(true)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)

        process.env.SMS_ENABLED = 'false'
        try {
            await deliverPatientNotices({ bookingId, now: new Date(Date.now() + HOUR_MS) })
        } finally {
            process.env.SMS_ENABLED = 'true'
        }
        expect(sms).not.toHaveBeenCalled()
        const [text] = await waiting(bookingId)
        expect(await waiting(bookingId)).toHaveLength(1)
        expect(text).toMatchObject({ channel: 'sms', attempts: 1 })

        await deliverPatientNotices({ bookingId, now: new Date(Date.now() + HOUR_MS) })
        expect(sms).toHaveBeenCalledTimes(1)
        expect(await waiting(bookingId)).toEqual([])
    })

    it('drops a notice unsent when its appointment has another status by the time it goes out', async () => {
        const { bookingId, appointmentId } = await storeRequest(120)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        expect(await waiting(bookingId)).toHaveLength(2)
        // A path that changes the status without replacing the queue, such as an older API.
        await db.updateTable('booking_appointments')
            .set({ status: APPOINTMENT_STATUS.CANCELLED })
            .where('id', '=', appointmentId)
            .execute()
        vi.restoreAllMocks()
        const sms = vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(true)
        const email = vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)

        const run = await deliverPatientNotices({ bookingId, now: new Date(Date.now() + HOUR_MS) })

        expect(run).toEqual({ sent: 0, retrying: 0, gaveUp: 0, stale: 2 })
        expect(sms).not.toHaveBeenCalled()
        expect(email).not.toHaveBeenCalled()
        expect(await waiting(bookingId)).toEqual([])
    })

    it('drops a notice whose appointment changed status and back since it was written', async () => {
        const { bookingId, appointmentId } = await storeRequest(240)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        expect(await waiting(bookingId)).toHaveLength(2)
        // An older API moves the visit to pending payment and back, without touching the queue.
        for (const status of [APPOINTMENT_STATUS.PENDING_PAYMENT, APPOINTMENT_STATUS.CONFIRMED]) {
            await db.updateTable('booking_appointments')
                .set({ status, status_changed_at: new Date(Date.now() + 60_000).toISOString() })
                .where('id', '=', appointmentId)
                .execute()
        }
        vi.restoreAllMocks()
        const sms = vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(true)
        const email = vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)

        const run = await deliverPatientNotices({ bookingId, now: new Date(Date.now() + HOUR_MS) })

        expect(run).toEqual({ sent: 0, retrying: 0, gaveUp: 0, stale: 2 })
        expect(sms).not.toHaveBeenCalled()
        expect(email).not.toHaveBeenCalled()
    })

    it('texts no status notice to a number the patient never confirmed with a code', async () => {
        const { bookingId, appointmentId } = await storeRequest(255, e164(), false)
        const sms = vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(true)
        const email = vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)

        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )

        expect(sms).not.toHaveBeenCalled()
        expect(email).toHaveBeenCalledTimes(1)
        expect(await waiting(bookingId)).toEqual([])
    })

    it('queues a cancellation text made while SMS is off, and sends it once SMS is on', async () => {
        const { bookingId, appointmentId } = await storeRequest(135)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)
        const sms = vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(true)

        process.env.SMS_ENABLED = 'false'
        try {
            const cancelled = await appointmentService.updateAppointmentStatus(
                { appointmentId, status: BookingAppointmentStatus.Cancelled },
                owner,
                'test|staff'
            )
            expect(cancelled.hasErrors).toBe(false)
        } finally {
            process.env.SMS_ENABLED = 'true'
        }
        expect(sms).not.toHaveBeenCalled()
        expect(await waiting(bookingId)).toMatchObject([{ channel: 'sms', attempts: 0 }])

        await deliverPatientNotices({ bookingId })
        expect(sms).toHaveBeenCalledTimes(1)
        expect(sms.mock.calls[0]?.[0].body).toContain('cancelled')
        expect(await waiting(bookingId)).toEqual([])
    })

    it('gives up on an email SES does not answer in time, and keeps it for a retry', async () => {
        const { bookingId, appointmentId } = await storeRequest(165)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        vi.restoreAllMocks()
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(true)
        const before = process.env.SES_FROM_ADDRESS
        process.env.SES_FROM_ADDRESS = faker.internet.exampleEmail()
        // Stands in for the SES deadline, which a test cannot fast-forward.
        const deadline = new AbortController()
        const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
        // SES never answers: the send ends only when its abort signal fires.
        const send = vi.spyOn(SESv2Client.prototype, 'send').mockImplementation((_command, options) =>
            new Promise((_resolve, reject) => {
                const signal = (options as { abortSignal?: AbortSignal } | undefined)?.abortSignal
                signal?.addEventListener('abort', () => reject(new Error('Request aborted')))
            }))
        try {
            const run = deliverPatientNotices({ bookingId, now: new Date(Date.now() + HOUR_MS) })
            await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))
            expect(timeout).toHaveBeenCalledWith(SES_SEND_TIMEOUT_MS)
            deadline.abort()
            expect(await run).toMatchObject({ sent: 1, retrying: 1 })
        } finally {
            if (before === undefined) {
                delete process.env.SES_FROM_ADDRESS
            } else {
                process.env.SES_FROM_ADDRESS = before
            }
        }
        // One try failed with the status change, the second timed out.
        expect(await waiting(bookingId)).toMatchObject([{ channel: 'email', attempts: 2 }])
        await db.deleteFrom('booking_patient_notices').where('booking_submission_id', '=', bookingId).execute()
    })

    it('keeps a committed status change when sending its notices fails', async () => {
        const { bookingId, appointmentId } = await storeRequest(150)
        vi.spyOn(notifications, 'sendBookingSms').mockRejectedValue(new Error('outbox unavailable'))
        vi.spyOn(notifications, 'sendBookingNotice').mockRejectedValue(new Error('outbox unavailable'))

        const confirmed = await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        expect(confirmed.hasErrors).toBe(false)
        expect(confirmed.data.status).toBe(BookingAppointmentStatus.Confirmed)
        expect(await waiting(bookingId)).not.toEqual([])
        await db.deleteFrom('booking_patient_notices').where('booking_submission_id', '=', bookingId).execute()
    })

    it('gives up after the last try, deletes the row, and logs no number or address', async () => {
        const { bookingId, appointmentId, patient } = await storeRequest(120)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        const error = vi.spyOn(logger, 'error')

        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        // Each run is past the longest wait, so every row is due again.
        for (let run = 1; run < MAX_PATIENT_NOTICE_ATTEMPTS; run += 1) {
            await deliverPatientNotices({ bookingId, now: new Date(Date.now() + run * 2 * HOUR_MS) })
        }

        expect(await waiting(bookingId)).toEqual([])
        // The logger is called as (message, fields).
        const calls = error.mock.calls as unknown as Array<[string, unknown]>
        const gaveUp = calls.filter(([message]) => message === 'Patient notice given up')
        expect(gaveUp.map(([, fields]) => fields)).toEqual(expect.arrayContaining([
            { bookingId, channel: 'email', attempts: MAX_PATIENT_NOTICE_ATTEMPTS },
            { bookingId, channel: 'sms', attempts: MAX_PATIENT_NOTICE_ATTEMPTS }
        ]))
        expect(gaveUp).toHaveLength(2)
        const logged = JSON.stringify(error.mock.calls)
        expect(logged).not.toContain(patient.phone)
        expect(logged).not.toContain(patient.email)
    })

    it('leaves notices queued once too little time is left to send another', async () => {
        const { bookingId, appointmentId } = await storeRequest(270)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        vi.restoreAllMocks()
        const sms = vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(true)
        const email = vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)
        const later = new Date(Date.now() + HOUR_MS)
        // Enough time for one send, then too little for the next.
        const left = [PATIENT_NOTICE_SEND_BUDGET_MS, PATIENT_NOTICE_SEND_BUDGET_MS - 1]
        const remainingMs = () => left.shift() ?? 0

        const run = await deliverPatientNotices({ bookingId, now: later, remainingMs })

        expect(run).toEqual({ sent: 1, retrying: 0, gaveUp: 0, stale: 0 })
        expect(sms.mock.calls.length + email.mock.calls.length).toBe(1)
        expect(await waiting(bookingId)).toHaveLength(1)

        expect(await deliverPatientNotices({ bookingId, now: later })).toMatchObject({ sent: 1 })
        expect(await waiting(bookingId)).toEqual([])
    })

    it('waits longer after each failure, up to an hour', () => {
        expect([1, 2, 3, 7, 20].map(patientNoticeBackoffMs)).toEqual([60_000, 120_000, 240_000, 3_600_000, 3_600_000])
    })

    it('purges a notice three days old, sent or not, and keeps a newer one', async () => {
        const { bookingId, appointmentId } = await storeRequest(180)
        vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(false)
        vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(false)
        await appointmentService.updateAppointmentStatus(
            { appointmentId, status: BookingAppointmentStatus.Confirmed },
            owner,
            'test|staff'
        )
        expect(await waiting(bookingId)).toHaveLength(2)

        const almost = new Date(Date.now() + (PATIENT_NOTICE_RETENTION_HOURS - 1) * HOUR_MS)
        expect((await purgePatientNotices({ write: false, now: almost })).patientNoticesDeleted).toBe(0)
        const past = new Date(Date.now() + (PATIENT_NOTICE_RETENTION_HOURS + 1) * HOUR_MS)
        expect((await purgePatientNotices({ write: false, now: past })).patientNoticesDeleted).toBeGreaterThanOrEqual(2)
        await purgePatientNotices({ write: true, now: past })
        expect(await waiting(bookingId)).toEqual([])
    })
})
