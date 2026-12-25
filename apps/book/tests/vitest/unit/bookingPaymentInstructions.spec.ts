import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import {
    BookingBankAccountType,
    BookingPaymentMethod,
    type PatientPaymentInstructions
} from '@findadoc/graphql'
import BookingPaymentInstructions from '~/components/BookingPaymentInstructions.vue'

const NONE: PatientPaymentInstructions = {
    method: null,
    feeJpy: null,
    cardUrl: null,
    cardSentByStaff: false,
    bank: null,
    payPayQrDataUrl: null
}

async function mountPayment(payment: Partial<PatientPaymentInstructions>) {
    return mountSuspended(BookingPaymentInstructions, { props: { payment: { ...NONE, ...payment } } })
}

describe('BookingPaymentInstructions', () => {
    it('shows the bank account in Japanese, with the method and the fee', async () => {
        const wrapper = await mountPayment({
            method: BookingPaymentMethod.BankTransfer,
            feeJpy: 5000,
            bank: {
                bankName: 'みずほ銀行',
                bankBranch: '渋谷支店',
                accountType: BookingBankAccountType.Ordinary,
                accountNumber: '1234567',
                accountHolder: 'フジ クリニック'
            }
        })
        const bank = wrapper.get('[data-testid="patient-booking-payment-bank"]')
        expect(bank.attributes('lang')).toBe('ja-JP')
        expect(bank.text()).toContain('普通')
        expect(bank.text()).toContain('1234567')
        expect(wrapper.get('[data-testid="patient-booking-payment-method"]').text()).toBe('Bank transfer')
        expect(wrapper.get('[data-testid="patient-booking-payment-fee"]').text()).toContain('5,000')
    })

    it('links an https card page in a new tab, and refuses any other scheme', async () => {
        const card = await mountPayment({ method: BookingPaymentMethod.CreditCard, cardUrl: 'https://pay.example.com/c' })
        const link = card.get('[data-testid="patient-booking-payment-card"]')
        expect(link.attributes('href')).toBe('https://pay.example.com/c')
        expect(link.attributes('rel')).toBe('noopener noreferrer')

        const unsafe = await mountPayment({ method: BookingPaymentMethod.CreditCard, cardUrl: 'javascript:alert(1)' })
        expect(unsafe.find('[data-testid="patient-booking-payment-card"]').exists()).toBe(false)
        expect(unsafe.find('[data-testid="patient-booking-payment-fallback"]').exists()).toBe(true)
    })

    it('shows the PayPay QR only as an image data URL', async () => {
        const qr = 'data:image/png;base64,iVBORw0KGgo='
        const wrapper = await mountPayment({ method: BookingPaymentMethod.PayPay, payPayQrDataUrl: qr })
        const image = wrapper.get('[data-testid="patient-booking-payment-paypay"]')
        expect(image.attributes('src')).toBe(qr)
        expect(image.attributes('alt')).not.toBe('')

        const other = await mountPayment({ method: BookingPaymentMethod.PayPay, payPayQrDataUrl: 'https://example.com/qr.png' })
        expect(other.find('[data-testid="patient-booking-payment-paypay"]').exists()).toBe(false)
    })

    it('says the clinic will be in touch when the clinic has not set the method up', async () => {
        const wrapper = await mountPayment({ method: BookingPaymentMethod.BankTransfer })
        expect(wrapper.get('[data-testid="patient-booking-payment-fallback"]').text())
            .toBe('The clinic will contact you with payment instructions.')
    })
})
