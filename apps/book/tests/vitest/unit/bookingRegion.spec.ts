import { describe, expect, it } from 'vitest'
import { bookingAvailability, bookingConfirmationsComplete, bookingRefusal, isBookingRefusal } from '@/utils/formQuery'
import { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'

// Booking is offered only to people in Japan.
describe('booking region and confirmations', () => {
    it('reads the API\'s region refusal as its own reason', () => {
        expect(bookingRefusal({
            errors: [{
                message: 'Booking is only available to people in Japan',
                code: ErrorCode.BOOKING_REGION_UNAVAILABLE,
                field: undefined
            }]
        })).to.equal('regionUnavailable')
        expect(bookingRefusal({
            errors: [{ message: 'Validation Failed', code: ErrorCode.INVALID_INPUT, field: 'email' }]
        })).to.equal('failed')
    })

    // The clinic stopped offering SMS after the page loaded.
    it('reads the API\'s SMS refusal as its own reason', () => {
        expect(bookingRefusal({
            errors: [{ message: 'SMS not offered', code: ErrorCode.SMS_NOT_OFFERED, field: 'smsOptIn' }]
        })).to.equal('smsNotOffered')
    })

    // SMS was chosen with a landline, which cannot take a text.
    it('reads the API\'s SMS phone refusal as its own reason', () => {
        expect(bookingRefusal({
            errors: [{ message: 'Validation Failed', code: ErrorCode.SMS_PHONE_NOT_MOBILE, field: 'phone' }]
        })).to.equal('smsPhoneNotMobile')
    })

    // A wrong code stays in its box; an expired, used, or missing code means ask for a new one.
    it.each([
        [ErrorCode.SMS_CODE_INVALID, 'smsCodeInvalid'],
        [ErrorCode.SMS_CODE_EXPIRED, 'smsCodeExpired'],
        [ErrorCode.SMS_CODE_REQUIRED, 'smsCodeExpired'],
        [ErrorCode.SMS_CODE_NOT_SENT, 'smsCodeNotSent']
    ])('reads %s as %s', (code, refusal) => {
        expect(bookingRefusal({ errors: [{ message: 'Validation Failed', code, field: 'smsCode' }] }))
            .to.equal(refusal)
        expect(isBookingRefusal(refusal)).to.equal(true)
    })

    it('keeps the API answer when there is one', () => {
        expect(bookingAvailability({ data: { bookingAvailable: true }, hasErrors: false })).to.equal(true)
        expect(bookingAvailability({ data: { bookingAvailable: false }, hasErrors: false })).to.equal(false)
    })

    // A failed or timed-out check is not permission to show the form.
    it('reads a failed availability check as no answer', () => {
        expect(bookingAvailability({ data: {}, hasErrors: true })).to.equal(null)
        expect(bookingAvailability({ data: { bookingAvailable: true }, hasErrors: true })).to.equal(null)
        expect(bookingAvailability({ data: {}, hasErrors: false })).to.equal(null)
        expect(bookingAvailability({ data: { bookingAvailable: null }, hasErrors: false })).to.equal(null)
    })

    it('blocks submit until both boxes are ticked', () => {
        expect(bookingConfirmationsComplete({ confirmedInJapan: false, healthDataConsent: false })).to.equal(false)
        expect(bookingConfirmationsComplete({ confirmedInJapan: true, healthDataConsent: false })).to.equal(false)
        expect(bookingConfirmationsComplete({ confirmedInJapan: false, healthDataConsent: true })).to.equal(false)
        expect(bookingConfirmationsComplete({ confirmedInJapan: true, healthDataConsent: true })).to.equal(true)
    })
})
