import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BookingAppointmentStatus, type PatientBookingView } from '@findadoc/graphql'
import { bookingRefusal } from '~/utils/booking/formQuery'
import { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'
import ManagePage from '~/pages/book/manage.vue'

const fetchPatientBooking = vi.fn()
const cancelPatientBooking = vi.fn()

vi.mock('~/utils/booking/formQuery', async importOriginal => ({
    ...await importOriginal<typeof import('~/utils/booking/formQuery')>(),
    fetchPatientBooking: (token: string) => fetchPatientBooking(token),
    cancelPatientBooking: (token: string, reason: string) => cancelPatientBooking(token, reason)
}))
vi.mock('~/composables/useClinicBranding', () => ({
    useClinicBranding: () => ({ show: vi.fn() })
}))

const BOOKING = {
    status: BookingAppointmentStatus.Requested,
    startsAt: '2026-12-10T01:00:00.000Z',
    canCancel: false,
    clinicId: null,
    clinicName: 'Fake Clinic',
    clinicNameJa: 'フェイククリニック',
    branding: null
} satisfies PatientBookingView

async function openManageLink() {
    window.history.replaceState(null, '', '/book/manage#fake-token-1234')
    const page = await mountSuspended(ManagePage)
    await flushPromises()
    return page
}

describe('bookingRefusal', () => {
    it('reads no answer or an API-side failure as unavailable, not as a refusal', () => {
        const error = (code: ErrorCode) => ({ errors: [{ message: 'x', code, field: undefined }] })

        expect(bookingRefusal(error(ErrorCode.NETWORK))).toBe('unavailable')
        expect(bookingRefusal(error(ErrorCode.INTERNAL_SERVER_ERROR))).toBe('unavailable')
        expect(bookingRefusal(error(ErrorCode.TOO_MANY_REQUESTS))).toBe('rateLimited')
        expect(bookingRefusal(error(ErrorCode.INVALID_INPUT))).toBe('failed')
    })
})

describe('/book/manage', () => {
    beforeEach(() => {
        fetchPatientBooking.mockReset()
        cancelPatientBooking.mockReset()
    })

    afterEach(() => {
        window.history.replaceState(null, '', '/')
    })

    it('says not found only when the API finds no booking for the token', async () => {
        fetchPatientBooking.mockResolvedValue(null)
        const page = await openManageLink()

        expect(page.find('[data-testid="patient-booking-not-found"]').exists()).toBe(true)
        expect(page.find('[data-testid="patient-booking-retry"]').exists()).toBe(false)
    })

    it('offers a retry with the same token when the API cannot be reached, and keeps it out of the URL', async () => {
        fetchPatientBooking.mockResolvedValueOnce('unavailable').mockResolvedValueOnce(BOOKING)
        const page = await openManageLink()

        expect(window.location.hash).toBe('')
        expect(page.find('[data-testid="patient-booking-not-found"]').exists()).toBe(false)
        expect(page.get('[data-testid="patient-booking-unavailable"]').attributes('role')).toBe('alert')

        await page.get('[data-testid="patient-booking-retry"]').trigger('click')
        await flushPromises()

        expect(fetchPatientBooking).toHaveBeenNthCalledWith(2, 'fake-token-1234')
        expect(page.find('[data-testid="patient-booking-unavailable"]').exists()).toBe(false)
        expect(page.find('[data-testid="patient-booking-status"]').exists()).toBe(true)
    })

    it('keeps the booking and offers a retry when the reload after a failed cancel cannot get through', async () => {
        const cancellable = { ...BOOKING, canCancel: true }
        fetchPatientBooking.mockResolvedValueOnce(cancellable)
            .mockResolvedValueOnce('unavailable')
            .mockResolvedValueOnce(cancellable)
        cancelPatientBooking.mockResolvedValueOnce('unavailable')
        const page = await openManageLink()

        await page.get('[data-testid="patient-booking-cancel"]').trigger('submit')
        await page.get('[data-testid="patient-booking-confirm-cancel"]').trigger('click')
        await flushPromises()

        expect(page.find('[data-testid="patient-booking-status"]').exists()).toBe(true)
        await page.get('[data-testid="patient-booking-retry"]').trigger('click')
        await flushPromises()

        expect(fetchPatientBooking).toHaveBeenCalledTimes(3)
        expect(page.find('[data-testid="patient-booking-status"]').exists()).toBe(true)
        expect(page.find('[data-testid="patient-booking-retry"]').exists()).toBe(false)
    })

    it('does not call the booking the latest status when the reload after a failed cancel fails', async () => {
        const cancellable = { ...BOOKING, canCancel: true }
        fetchPatientBooking.mockResolvedValueOnce(cancellable).mockResolvedValueOnce('unavailable')
        cancelPatientBooking.mockResolvedValueOnce('unavailable')
        const page = await openManageLink()

        await page.get('[data-testid="patient-booking-cancel"]').trigger('submit')
        await page.get('[data-testid="patient-booking-confirm-cancel"]').trigger('click')
        await flushPromises()

        const error = page.get('[data-testid="patient-booking-cancel-error"]').text()
        expect(error).toContain('could not reach')
        expect(error).not.toContain('latest status is shown')
        expect(page.find('[data-testid="patient-booking-retry"]').exists()).toBe(true)
    })

    it('drops the retry once a later cancel goes through', async () => {
        const cancellable = { ...BOOKING, canCancel: true }
        fetchPatientBooking.mockResolvedValueOnce(cancellable).mockResolvedValueOnce('unavailable')
        cancelPatientBooking.mockResolvedValueOnce('unavailable')
            .mockResolvedValueOnce({ ...BOOKING, status: BookingAppointmentStatus.Cancelled })
        const page = await openManageLink()

        for (let attempt = 0; attempt < 2; attempt += 1) {
            await page.get('[data-testid="patient-booking-cancel"]').trigger('submit')
            await page.get('[data-testid="patient-booking-confirm-cancel"]').trigger('click')
            await flushPromises()
        }

        expect(page.find('[data-testid="patient-booking-retry"]').exists()).toBe(false)
        expect(page.find('[data-testid="patient-booking-cancel-error"]').exists()).toBe(false)
        expect(page.find('[data-testid="patient-booking-cancel"]').exists()).toBe(false)
    })

    it('keeps a cancel that went through when an earlier retry answers late', async () => {
        const cancellable = { ...BOOKING, canCancel: true }
        let answerRetry: (view: PatientBookingView) => void = () => undefined
        fetchPatientBooking.mockResolvedValueOnce(cancellable)
            .mockResolvedValueOnce('unavailable')
            .mockReturnValueOnce(new Promise<PatientBookingView>(resolve => {
                answerRetry = resolve
            }))
        cancelPatientBooking.mockResolvedValueOnce('unavailable')
            .mockResolvedValueOnce({ ...BOOKING, status: BookingAppointmentStatus.Cancelled })
        const page = await openManageLink()

        await page.get('[data-testid="patient-booking-cancel"]').trigger('submit')
        await page.get('[data-testid="patient-booking-confirm-cancel"]').trigger('click')
        await flushPromises()
        await page.get('[data-testid="patient-booking-retry"]').trigger('click')
        await page.get('[data-testid="patient-booking-cancel"]').trigger('submit')
        await page.get('[data-testid="patient-booking-confirm-cancel"]').trigger('click')
        await flushPromises()

        answerRetry(cancellable)
        await flushPromises()

        expect(page.find('[data-testid="patient-booking-cancel"]').exists()).toBe(false)
        expect(page.find('[data-testid="patient-booking-retry"]').exists()).toBe(false)
    })

    it('does not retry while a cancel is still going through', async () => {
        const cancellable = { ...BOOKING, canCancel: true }
        let answerCancel: (view: PatientBookingView) => void = () => undefined
        fetchPatientBooking.mockResolvedValueOnce(cancellable).mockResolvedValueOnce('unavailable')
        cancelPatientBooking.mockResolvedValueOnce('unavailable')
            .mockReturnValueOnce(new Promise<PatientBookingView>(resolve => {
                answerCancel = resolve
            }))
        const page = await openManageLink()

        await page.get('[data-testid="patient-booking-cancel"]').trigger('submit')
        await page.get('[data-testid="patient-booking-confirm-cancel"]').trigger('click')
        await flushPromises()
        await page.get('[data-testid="patient-booking-cancel"]').trigger('submit')
        await page.get('[data-testid="patient-booking-confirm-cancel"]').trigger('click')
        await flushPromises()

        const retryButton = page.get('[data-testid="patient-booking-retry"]')
        expect(retryButton.attributes('disabled')).toBeDefined()
        await retryButton.trigger('click')
        answerCancel({ ...BOOKING, status: BookingAppointmentStatus.Cancelled })
        await flushPromises()

        expect(fetchPatientBooking).toHaveBeenCalledTimes(2)
        expect(page.find('[data-testid="patient-booking-cancel"]').exists()).toBe(false)
        expect(page.find('[data-testid="patient-booking-retry"]').exists()).toBe(false)
    })

    it('shows the rate-limit message with a retry, not not-found', async () => {
        fetchPatientBooking.mockResolvedValue('rateLimited')
        const page = await openManageLink()

        expect(page.find('[data-testid="patient-booking-not-found"]').exists()).toBe(false)
        expect(page.find('[data-testid="patient-booking-retry"]').exists()).toBe(true)
    })
})
