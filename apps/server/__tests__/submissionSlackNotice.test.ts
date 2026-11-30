import { afterEach, describe, expect, it, vi } from 'vitest'
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import {
    notifySlackOfSubmission,
    submissionChatbotMessage,
    submissionsTopic
} from '../src/submissions/slackNotice.js'
import { SUBMISSION_KIND } from '../src/typeDefs/kyselyTypes.js'

const TOPIC_ARN = 'arn:aws:sns:ap-northeast-1:123456789012:findadoc-submissions'
type Message = { content: Record<string, string> }

const SUBMISSION_ID = '5f0c2f4e-0000-4000-8000-000000000001'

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

        await expect(notifySlackOfSubmission(SUBMISSION_ID, SUBMISSION_KIND.LISTING)).resolves.toBe(true)

        expect(send).toHaveBeenCalledTimes(1)
        const command = send.mock.calls[0]?.[0]
        expect(command).toBeInstanceOf(PublishCommand)
        const input = (command as PublishCommand).input
        expect(input.TopicArn).toBe(TOPIC_ARN)
        expect(input.Message).toContain(`/my-page/edit-submission/${SUBMISSION_ID}`)
    })

    it('names a clinic correction apart from a new listing', () => {
        const listing = JSON.parse(submissionChatbotMessage(SUBMISSION_ID, SUBMISSION_KIND.LISTING)) as Message
        const correction = JSON.parse(submissionChatbotMessage(SUBMISSION_ID, SUBMISSION_KIND.CORRECTION)) as Message
        expect(listing.content.title).toContain('New submission')
        expect(correction.content.title).toContain('Clinic correction')
    })

    it('sends an AWS Chatbot custom notification with only the link', () => {
        const message = JSON.parse(submissionChatbotMessage(SUBMISSION_ID, SUBMISSION_KIND.LISTING)) as {
            version: string
            source: string
            content: Record<string, string>
        }
        expect(message.version).toBe('1.0')
        expect(message.source).toBe('custom')
        expect(Object.keys(message.content).sort()).toEqual(['description', 'textType', 'title'])
        expect(message.content.description).toMatch(/^Waiting for moderation: <https?:\/\/[^|]+\|open submission>$/)
    })

    it('sends nothing when the topic is unset or not an SNS topic ARN', async () => {
        vi.stubEnv('TEST_ENABLED', 'false')
        const send = stubSns()

        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', '')
        await expect(notifySlackOfSubmission(SUBMISSION_ID, SUBMISSION_KIND.LISTING)).resolves.toBe(false)

        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', 'https://hooks.slack.com/services/T000/B000/fake')
        expect(submissionsTopic()).toBeUndefined()
        await expect(notifySlackOfSubmission(SUBMISSION_ID, SUBMISSION_KIND.LISTING)).resolves.toBe(false)

        expect(send).not.toHaveBeenCalled()
    })

    it('sends nothing in the test environment', async () => {
        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', TOPIC_ARN)
        vi.stubEnv('TEST_ENABLED', 'true')
        const send = stubSns()

        await expect(notifySlackOfSubmission(SUBMISSION_ID, SUBMISSION_KIND.LISTING)).resolves.toBe(false)
        expect(send).not.toHaveBeenCalled()
    })

    it('returns false instead of throwing when SNS fails', async () => {
        vi.stubEnv('SUBMISSIONS_TOPIC_ARN', TOPIC_ARN)
        vi.stubEnv('TEST_ENABLED', 'false')
        stubSns('fail')

        await expect(notifySlackOfSubmission(SUBMISSION_ID, SUBMISSION_KIND.LISTING)).resolves.toBe(false)
    })
})
