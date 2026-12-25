import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    BookingFieldSensitivity,
    BookingFormFieldType,
    BookingPhoneRegion,
    type BookingForm
} from '@findadoc/graphql'
import ClinicBookingForm from '~/components/ClinicBookingForm.vue'

const requestBookingSmsCode = vi.fn()

vi.mock('~/utils/formQuery', async importOriginal => ({
    ...await importOriginal<typeof import('~/utils/formQuery')>(),
    requestBookingSmsCode: (input: unknown) => requestBookingSmsCode(input)
}))

const FIRST_PHONE = '090-1234-5678'
const SECOND_PHONE = '080-8765-4321'

const FORM = {
    id: 'fake-form',
    version: 1,
    clinicName: 'Fake Clinic',
    clinicNameJa: 'フェイククリニック',
    clinicSiteId: null,
    facilityId: 'fake-facility',
    allowedDurations: [30],
    defaultDuration: 30,
    interpreters: [],
    languages: [],
    offersInterpretation: false,
    offersSms: true,
    practitioners: [],
    fields: [
        {
            id: 'email',
            type: BookingFormFieldType.Email,
            labelKey: 'bookingPage.fields.email',
            required: true,
            sensitivity: BookingFieldSensitivity.Standard,
            stepKey: 'contact'
        },
        {
            id: 'phone',
            type: BookingFormFieldType.Phone,
            labelKey: 'bookingPage.fields.phone',
            required: false,
            phoneRegion: BookingPhoneRegion.Jp,
            sensitivity: BookingFieldSensitivity.Standard,
            stepKey: 'contact'
        }
    ]
} satisfies BookingForm

async function mountForm() {
    return mountSuspended(ClinicBookingForm, {
        props: { form: FORM, query: { start: '2026-12-28T01:00:00.000Z' } },
        global: { stubs: { BookingSlotPicker: true, BookingDoctorPicker: true } }
    })
}

describe('ClinicBookingForm SMS code', () => {
    beforeEach(() => {
        requestBookingSmsCode.mockReset()
    })

    it('drops a code reply for a phone the patient has since changed', async () => {
        let reply: (value: { verificationId: string }) => void = () => undefined
        requestBookingSmsCode.mockReturnValue(new Promise(resolve => {
            reply = resolve
        }))
        const wrapper = await mountForm()
        await wrapper.get('[data-testid="clinic-booking-sms-opt-in-toggle"]').setValue(true)
        await wrapper.get('[data-testid="clinic-booking-field-phone"]').setValue(FIRST_PHONE)
        await wrapper.get('[data-testid="clinic-booking-confirm-in-japan"]').setValue(true)
        await wrapper.get('[data-testid="clinic-booking-health-consent"]').setValue(true)
        await wrapper.get('[data-testid="clinic-booking-form"]').trigger('submit')
        await flushPromises()
        expect(requestBookingSmsCode).toHaveBeenCalledTimes(1)

        await wrapper.get('[data-testid="clinic-booking-field-phone"]').setValue(SECOND_PHONE)
        reply({ verificationId: 'fake-verification' })
        await flushPromises()

        expect(wrapper.find('[data-testid="clinic-booking-sms-code-input"]').exists()).toBe(false)
        expect(wrapper.text()).not.toContain(FIRST_PHONE)
    })

    it('shows the code box for the phone the code went to', async () => {
        requestBookingSmsCode.mockResolvedValue({ verificationId: 'fake-verification' })
        const wrapper = await mountForm()
        await wrapper.get('[data-testid="clinic-booking-sms-opt-in-toggle"]').setValue(true)
        await wrapper.get('[data-testid="clinic-booking-field-phone"]').setValue(FIRST_PHONE)
        await wrapper.get('[data-testid="clinic-booking-confirm-in-japan"]').setValue(true)
        await wrapper.get('[data-testid="clinic-booking-health-consent"]').setValue(true)
        await wrapper.get('[data-testid="clinic-booking-form"]').trigger('submit')
        await flushPromises()

        expect(wrapper.find('[data-testid="clinic-booking-sms-code-input"]').exists()).toBe(true)
        expect(wrapper.text()).toContain(FIRST_PHONE)
    })
})
