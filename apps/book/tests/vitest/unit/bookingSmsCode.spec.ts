import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import BookingSmsCode from '~/components/BookingSmsCode.vue'

const PHONE = '090-1234-5678'

async function mountCode(props: Partial<{ modelValue: string, error: string, sending: boolean }> = {}) {
    return mountSuspended(BookingSmsCode, {
        props: { modelValue: '', phone: PHONE, error: '', sending: false, ...props }
    })
}

describe('BookingSmsCode', () => {
    it('says where the code went and asks for it in a one-time-code box', async () => {
        const wrapper = await mountCode()
        expect(wrapper.text()).toContain(PHONE)
        const input = wrapper.get('[data-testid="clinic-booking-sms-code-input"]')
        expect(input.attributes('autocomplete')).toBe('one-time-code')
        expect(input.attributes('inputmode')).toBe('numeric')
        expect(wrapper.get('label[for="booking-sms-code"]').text()).not.toBe('')
    })

    it('passes typed digits up and asks for a new code from a button', async () => {
        const wrapper = await mountCode()
        await wrapper.get('[data-testid="clinic-booking-sms-code-input"]').setValue('123456')
        expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['123456'])
        const resend = wrapper.get('[data-testid="clinic-booking-sms-code-resend"]')
        expect(resend.element.tagName).toBe('BUTTON')
        await resend.trigger('click')
        expect(wrapper.emitted('resend')).toHaveLength(1)
    })

    it('shows the error as an alert and cannot resend while a text is on its way', async () => {
        const wrapper = await mountCode({ error: 'Wrong code', sending: true })
        expect(wrapper.get('[data-testid="clinic-booking-sms-code-error"]').attributes('role')).toBe('alert')
        expect(wrapper.get('[data-testid="clinic-booking-sms-code-input"]').attributes('aria-invalid')).toBe('true')
        expect(wrapper.get('[data-testid="clinic-booking-sms-code-resend"]').attributes('disabled')).toBeDefined()
    })
})
