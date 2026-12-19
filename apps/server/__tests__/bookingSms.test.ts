import { afterEach, describe, expect, it, vi } from 'vitest'
import { faker } from '@faker-js/faker'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { patientRequestSms, patientStatusSms } from '../src/booking/smsCopy.js'
import { patientSmsTarget } from '../src/booking/sms.js'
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
        const manageUrl = `https://www.findadoc.jp/book/manage#${faker.string.alphanumeric(43)}`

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

    it('logs instead of sending without SMS_REGION, and never logs the number', async () => {
        vi.stubEnv('SMS_REGION', '')
        vi.stubEnv('TEST_ENABLED', 'false')
        const send = stubSns()
        const info = vi.spyOn(logger, 'info')

        await expect(sendTransactionalSms({ to: MOBILE_E164, body: 'hello', bookingId: faker.string.uuid() }))
            .resolves.toBe('logged')
        expect(send).not.toHaveBeenCalled()
        expect(JSON.stringify(info.mock.calls)).not.toContain(MOBILE_E164)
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
