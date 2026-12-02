import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { envVariables } from '../../utils/environmentVariables.js'
import { siteOrigin } from '../booking/links.js'
import { logger } from '../logger.js'
import { SUBMISSION_KIND, type SubmissionKindEnum } from '../typeDefs/kyselyTypes.js'

/**
 * Tells the moderators' Slack channel about a new submission or clinic correction.
 *
 * The API publishes to the `findadoc-submissions` SNS topic and AWS Chatbot posts it to
 * Slack (infra/lib/alertsStack.ts). A Slack webhook would not work: hooks.slack.com has
 * no IPv6 address, and the API VPC has no IPv4 NAT. SNS has a dual-stack endpoint.
 *
 * The message carries the submission id and a moderation link only. A submission is
 * unmoderated public input, so its name, Maps link, and notes stay out of Slack.
 * Without SUBMISSIONS_TOPIC_ARN (local, CI) nothing is sent. A failed publish is logged
 * and never fails the submission.
 */

const SNS_TOPIC_ARN = /^arn:aws:sns:([a-z0-9-]+):\d{12}:[\w-]+$/
const SNS_TIMEOUT_MS = 3000

let cachedClient: { region: string, client: SNSClient } | undefined

/** Topic ARN and region when SUBMISSIONS_TOPIC_ARN is an SNS topic ARN. Anything else turns the notice off. */
export function submissionsTopic(): { arn: string, region: string } | undefined {
    const arn = (envVariables.submissionsTopicArn() ?? '').trim()
    const match = SNS_TOPIC_ARN.exec(arn)
    const region = match?.[1]
    return region === undefined ? undefined : { arn, region }
}

export function submissionModerationUrl(submissionId: string): string {
    return `${siteOrigin()}/my-page/edit-submission/${encodeURIComponent(submissionId)}`
}

/** An AWS Chatbot custom notification. Chatbot renders `description` as Slack markdown. */
export function submissionChatbotMessage(submissionId: string, kind: SubmissionKindEnum): string {
    const title = kind === SUBMISSION_KIND.CORRECTION ? ':memo: Clinic correction' : ':inbox_tray: New submission'
    return JSON.stringify({
        version: '1.0',
        source: 'custom',
        content: {
            textType: 'client-markdown',
            title,
            description: `Waiting for moderation: <${submissionModerationUrl(submissionId)}|open submission>`
        }
    })
}

function snsClient(region: string): SNSClient {
    if (cachedClient?.region !== region) {
        cachedClient = {
            region,
            client: new SNSClient({
                region,
                // Dual-stack endpoint: the API VPC has no IPv4 NAT.
                endpoint: `https://sns.${region}.api.aws`
            })
        }
    }
    return cachedClient.client
}

/** Returns whether SNS accepted the message. Never throws. */
export async function notifySlackOfSubmission(submissionId: string, kind: SubmissionKindEnum): Promise<boolean> {
    const topic = submissionsTopic()

    if (topic === undefined || envVariables.isTestingEnvironment()) {
        return false
    }

    try {
        await snsClient(topic.region).send(
            new PublishCommand({ TopicArn: topic.arn, Message: submissionChatbotMessage(submissionId, kind) }),
            { abortSignal: AbortSignal.timeout(SNS_TIMEOUT_MS) }
        )
        return true
    } catch (error) {
        // Log the error kind only. The id is not personal data.
        logger.warn(`Slack submission notice for ${submissionId} failed: ${error instanceof Error ? error.name : 'unknown'}`)
        return false
    }
}
