import { afterEach, describe, expect, it, vi } from 'vitest'
import { faker } from '@faker-js/faker'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { patientPendingPaymentSms, patientRequestSms, patientStatusSms } from '../src/booking/smsCopy.js'
import { patientSmsTarget } from '../src/booking/sms.js'
import { toSmsE164 } from '../src/booking/smsPhone.js'
import { sendBookingSms } from '../src/booking/notifications.js'
import { sendTransactionalSms, smsSenderId } from '../src/sms/snsSmsClient.js'
import { logger } from '../src/logger.js'

// 01:00 UTC is 10:00 in Japan, on a Monday.
const STARTS_AT = new Date('2026-11-02T01:00:00.000Z')
const MOBILE = '090-1234-5678'
const MOBILE_E164 = '+819012345678'

function stubSns(result: 'ok' | 'fail' = 'ok') {
    return vi.spyOn(SNSClient.prototype, 'send').mockImplementation(async () => {
        if (result === 'fail') {
            throw new Error('InvalidParameter')
        }
        return { MessageId: 'fake' }
    })
}

describe('patient SMS copy', () => {
    it('gives the clinic, the receipt, the Japan time, and the manage link in the patient language', () => {
        const clinicName = faker.company.name()
        const manageUrl = `https://book.findadoc.jp/manage#${faker.string.alphanumeric(43)}`

        const english = patientRequestSms({ locale: 'en-US', clinicName, startsAt: STARTS_AT, manageUrl })
        expect(english.split('\n')).toEqual([
            clinicName,
            'We received your request',
            'Monday, November 2, 2026 at 10:00 AM (Japan time)',
            'To see or cancel this request, open your private link:',
            manageUrl
        ])

        const japanese = patientRequestSms({ locale: 'ja-JP', clinicName, startsAt: STARTS_AT, manageUrl })
        expect(japanese).toContain('予約リクエストを受け付けました')
        expect(japanese).toContain('日本時間')
        expect(japanese).toContain(manageUrl)
    })

    it('points a visit that waits for payment to the payment instructions on the manage page', () => {
        const clinicName = faker.company.name()
        const manageUrl = `https://book.findadoc.jp/manage#${faker.string.alphanumeric(43)}`

        const text = patientPendingPaymentSms({
            locale: 'en-US',
            clinicName,
            startsAt: STARTS_AT,
            method: 'bankTransfer',
            manageUrl
        })
        expect(text.split('\n')).toEqual([
            clinicName,
            'Payment needed to confirm your appointment',
            'Monday, November 2, 2026 at 10:00 AM (Japan time)',
            'Payment method: Bank transfer',
            'Payment instructions are on your booking page:',
            manageUrl
        ])
        const noMethod = patientPendingPaymentSms({ locale: 'ja-JP', clinicName, startsAt: STARTS_AT, method: null, manageUrl })
        expect(noMethod).toContain('お支払い方法は予約ページでご確認ください')
        expect(noMethod).not.toContain('銀行振込')
    })

    it('falls back to English for a locale the site does not have', () => {
        const clinicName = faker.company.name()
        const text = patientStatusSms({
            locale: 'xx-XX',
            status: 'confirmed',
            clinicName,
            startsAt: STARTS_AT,
            clinicNote: null
        })
        expect(text.split('\n')).toEqual([
            clinicName,
            'Your appointment is confirmed',
            'Monday, November 2, 2026 at 10:00 AM (Japan time)'
        ])
    })

    it('carries the clinic note on a decline', () => {
        const clinicNote = faker.lorem.sentence()
        const text = patientStatusSms({
            locale: 'en-US',
            status: 'declined',
            clinicName: faker.company.name(),
            startsAt: STARTS_AT,
            clinicNote
        })
        expect(text).toContain('Your appointment request was declined')
        expect(text.endsWith(`Note from the clinic: ${clinicNote}`)).toBe(true)
    })
})

describe('toSmsE164', () => {
    it('takes a Japanese mobile in any spelling', () => {
        expect(toSmsE164('090-1234-5678')).toBe('+819012345678')
        expect(toSmsE164('０８０－１２３４－５６７８')).toBe('+818012345678')
        expect(toSmsE164('+81 70 1234 5678')).toBe('+817012345678')
        expect(toSmsE164('+81 090-1234-5678')).toBe('+819012345678')
    })

    it('refuses a Japanese landline, IP phone, or toll-free number, which cannot take a text', () => {
        expect(toSmsE164('03-1234-5678')).toBeNull()
        expect(toSmsE164('050-1234-5678')).toBeNull()
        expect(toSmsE164('0120-123-456')).toBeNull()
    })

    it('takes an overseas mobile written with its country code', () => {
        expect(toSmsE164('+44 7911 123456')).toBe('+447911123456')
        expect(toSmsE164('+33 6 12 34 56 78')).toBe('+33612345678')
        // The US plan cannot tell a mobile from a landline, so it is let through.
        expect(toSmsE164('+1 415 555 2671')).toBe('+14155552671')
    })

    it('refuses an overseas landline, a number that is not one, and empty input', () => {
        expect(toSmsE164('+44 20 7946 0958')).toBeNull()
        expect(toSmsE164('+33 1 42 34 56 78')).toBeNull()
        expect(toSmsE164('call me')).toBeNull()
        expect(toSmsE164('')).toBeNull()
        expect(toSmsE164(null)).toBeNull()
    })
})

describe('patientSmsTarget', () => {
    afterEach(() => {
        vi.unstubAllEnvs()
    })

    it('texts a mobile only when the patient asked and SMS can be sent', () => {
        vi.stubEnv('SMS_ENABLED', 'true')
        expect(patientSmsTarget(true, MOBILE)).toBe(MOBILE_E164)
        expect(patientSmsTarget(false, MOBILE)).toBeUndefined()
        expect(patientSmsTarget(true, '03-1234-5678')).toBeUndefined()
        expect(patientSmsTarget(true, undefined)).toBeUndefined()

        vi.stubEnv('SMS_ENABLED', 'false')
        expect(patientSmsTarget(true, MOBILE)).toBeUndefined()
    })
})

describe('SNS SMS client', () => {
    afterEach(() => {
        vi.unstubAllEnvs()
        vi.restoreAllMocks()
    })

    it('publishes a transactional text to the phone number with the sender ID', async () => {
        vi.stubEnv('SMS_REGION', 'ap-northeast-1')
        vi.stubEnv('SMS_SENDER_ID', 'FindaDoc')
        vi.stubEnv('TEST_ENABLED', 'false')
        const send = stubSns()
        const body = faker.lorem.sentence()

        await expect(sendTransactionalSms({ to: MOBILE_E164, body, bookingId: faker.string.uuid() }))
            .resolves.toBe('sent')

        const command = send.mock.calls[0]?.[0]
        expect(command).toBeInstanceOf(PublishCommand)
        const input = (command as PublishCommand).input
        expect(input.PhoneNumber).toBe(MOBILE_E164)
        expect(input.Message).toBe(body)
        expect(input.TopicArn).toBeUndefined()
        expect(input.MessageAttributes?.['AWS.SNS.SMS.SMSType']?.StringValue).toBe('Transactional')
        expect(input.MessageAttributes?.['AWS.SNS.SMS.SenderID']?.StringValue).toBe('FindaDoc')
    })

    it('leaves out a sender ID SNS would refuse', () => {
        vi.stubEnv('SMS_SENDER_ID', 'FindADocJapan')
        expect(smsSenderId()).toBeUndefined()
        vi.stubEnv('SMS_SENDER_ID', '12345')
        expect(smsSenderId()).toBeUndefined()
        vi.stubEnv('SMS_SENDER_ID', '')
        expect(smsSenderId()).toBeUndefined()
    })

    it('logs instead of sending without SMS_REGION, and never logs the number or the text', async () => {
        vi.stubEnv('SMS_REGION', '')
        const send = stubSns()
        const info = vi.spyOn(logger, 'info')
        const body = `Open https://book.findadoc.jp/manage#${faker.string.alphanumeric(43)}`

        await expect(sendTransactionalSms({ to: MOBILE_E164, body, bookingId: faker.string.uuid() }))
            .resolves.toBe('logged')
        expect(send).not.toHaveBeenCalled()
        const logged = JSON.stringify(info.mock.calls)
        expect(logged).not.toContain(MOBILE_E164)
        expect(logged).not.toContain(body)
        expect(logged).not.toContain('manage#')
    })

    it('reports a refused text as not sent, without the number or the message in the log', async () => {
        vi.stubEnv('SMS_REGION', 'ap-northeast-1')
        vi.stubEnv('TEST_ENABLED', 'false')
        stubSns('fail')
        const error = vi.spyOn(logger, 'error')
        const body = faker.lorem.sentence()

        await expect(sendBookingSms({ to: MOBILE_E164, bookingId: faker.string.uuid(), body })).resolves.toBe(false)
        const logged = JSON.stringify(error.mock.calls)
        expect(logged).not.toContain(MOBILE_E164)
        expect(logged).not.toContain(body)
    })
})
