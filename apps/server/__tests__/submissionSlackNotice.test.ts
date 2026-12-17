import { afterEach, describe, expect, it, vi } from 'vitest'
import { faker } from '@faker-js/faker'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { FacilityCorrectionReason } from '@findadoc/graphql'
import {
    notifySlackOfSubmission,
    submissionChatbotMessage,
    submissionNoticeTime,
    submissionsTopic,
    type SubmissionNotice
} from '../src/submissions/slackNotice.js'
import { SUBMISSION_KIND } from '../src/typeDefs/kyselyTypes.js'

const TOPIC_ARN = 'arn:aws:sns:ap-northeast-1:123456789012:findadoc-submissions'
type Message = { content: Record<string, string> }

const SUBMISSION_ID = faker.string.uuid()
// 13:37 UTC is 22:37 in Japan.
const CREATED = '2026-12-06T13:37:00.000Z'

const LISTING: SubmissionNotice = { id: SUBMISSION_ID, kind: SUBMISSION_KIND.LISTING, createdDate: CREATED }
const CORRECTION: SubmissionNotice = {
    id: SUBMISSION_ID,
    kind: SUBMISSION_KIND.CORRECTION,
    createdDate: CREATED,
    facilityName: faker.company.name(),
    correctionReasons: [FacilityCorrectionReason.WrongLanguages, FacilityCorrectionReason.WrongPayment]
}

function description(notice: SubmissionNotice): string {
    return (JSON.parse(submissionChatbotMessage(notice)) as Message).content.description ?? ''
}

function stubSns(result: 'ok' | 'fail' = 'ok') {
    return vi.spyOn(SNSClient.prototype, 'send').mockImplementation(async () => {
        if (result === 'fail') {
            throw new Error('ServiceUnavailable')
        }
        return { MessageId: 'fake' }
    })
}

describe('new submission Slack notice', () => {
    afterEach(() => {
        vi.unstubAllEnvs()
        vi.restoreAllMocks()
    })

    it('publishes the moderation link to the submissions topic', async () => {
        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', TOPIC_ARN)
        vi.stubEnv('TEST_ENABLED', 'false')
        const send = stubSns()

        await expect(notifySlackOfSubmission(LISTING)).resolves.toBe(true)

        expect(send).toHaveBeenCalledTimes(1)
        const command = send.mock.calls[0]?.[0]
        expect(command).toBeInstanceOf(PublishCommand)
        const input = (command as PublishCommand).input
        expect(input.TopicArn).toBe(TOPIC_ARN)
        expect(input.Message).toContain(`/submissions/${SUBMISSION_ID}`)
    })

    it('links to the submission in the admin app', () => {
        vi.stubEnv('ADMIN_URL', 'https://admin.findadoc.jp/')
        expect(description(LISTING)).toContain(`<https://admin.findadoc.jp/submissions/${SUBMISSION_ID}|`)
    })

    it('falls back to the admin app for the environment when ADMIN_URL is not an origin', () => {
        vi.stubEnv('ADMIN_URL', '')
        vi.stubEnv('NODE_ENV', 'production')
        expect(description(LISTING)).toContain(`<https://admin.findadoc.jp/submissions/${SUBMISSION_ID}|`)
        vi.stubEnv('NODE_ENV', 'development')
        expect(description(LISTING)).toContain(`<http://localhost:3001/submissions/${SUBMISSION_ID}|`)
    })

    it('names a clinic correction apart from a new listing', () => {
        const listing = JSON.parse(submissionChatbotMessage(LISTING)) as Message
        const correction = JSON.parse(submissionChatbotMessage(CORRECTION)) as Message
        expect(listing.content.title).toContain('New doctor submission')
        expect(correction.content.title).toContain('Clinic correction')
    })

    it('sends an AWS Chatbot custom notification with a link to the submission', () => {
        const message = JSON.parse(submissionChatbotMessage(LISTING)) as {
            version: string
            source: string
            content: Record<string, string>
        }
        expect(message.version).toBe('1.0')
        expect(message.source).toBe('custom')
        expect(Object.keys(message.content).sort()).toEqual(['description', 'textType', 'title'])
        expect(message.content.description).toMatch(
            /<https?:\/\/[^|]+\/submissions\/[\w-]+\|Open submission in admin →>/
        )
    })

    it('shows the submission time in Japan time', () => {
        expect(submissionNoticeTime(CREATED)).toBe('6 Dec 2026, 22:37 JST')
        expect(description(LISTING)).toContain('*Submitted:* 6 Dec 2026, 22:37 JST')
        expect(submissionNoticeTime('not a date')).toBeUndefined()
    })

    it('names the listed clinic, or says the doctor came with a Maps link', () => {
        const facilityName = faker.company.name()

        expect(description({ ...LISTING, facilityName })).toContain(`*Clinic:* ${facilityName}`)
        expect(description(LISTING)).toContain('*Clinic:* not listed yet (Maps link)')
    })

    it('lists the reasons for a correction', () => {
        expect(description(CORRECTION)).toContain('*Reported:* Wrong languages, Wrong payment or insurance')
        expect(description(LISTING)).not.toContain('Reported')
    })

    it('escapes Slack markup in a clinic name', () => {
        const text = description({ ...LISTING, facilityName: 'A & B <https://evil.example|click>' })
        expect(text).toContain('*Clinic:* A &amp; B &lt;https://evil.example|click&gt;')
        expect(text).not.toContain('<https://evil.example')
    })

    it('sends nothing when the topic is unset or not an SNS topic ARN', async () => {
        vi.stubEnv('TEST_ENABLED', 'false')
        const send = stubSns()

        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', '')
        await expect(notifySlackOfSubmission(LISTING)).resolves.toBe(false)

        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', 'https://hooks.slack.com/services/T000/B000/fake')
        expect(submissionsTopic()).toBeUndefined()
        await expect(notifySlackOfSubmission(LISTING)).resolves.toBe(false)

        expect(send).not.toHaveBeenCalled()
    })

    it('sends nothing in the test environment', async () => {
        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', TOPIC_ARN)
        vi.stubEnv('TEST_ENABLED', 'true')
        const send = stubSns()

        await expect(notifySlackOfSubmission(LISTING)).resolves.toBe(false)
        expect(send).not.toHaveBeenCalled()
    })

    it('returns false instead of throwing when SNS fails', async () => {
        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', TOPIC_ARN)
        vi.stubEnv('TEST_ENABLED', 'false')
        stubSns('fail')

        await expect(notifySlackOfSubmission(LISTING)).resolves.toBe(false)
    })
})
