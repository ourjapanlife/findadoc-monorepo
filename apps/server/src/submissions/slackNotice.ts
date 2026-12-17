import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { FacilityCorrectionReason } from '@findadoc/graphql'
import { envVariables } from '../../utils/environmentVariables.js'
import { adminOrigin } from '../booking/links.js'
import { logger } from '../logger.js'
import { SUBMISSION_KIND, type SubmissionKindEnum } from '../typeDefs/kyselyTypes.js'

/**
 * Tells the moderators' Slack channel about a new submission or clinic correction.
 *
 * The API publishes to the `findadoc-submissions` SNS topic and AWS Chatbot posts it to
 * Slack (infra/lib/alertsStack.ts). A Slack webhook would not work: hooks.slack.com has
 * no IPv6 address, and the API VPC has no IPv4 NAT. SNS has a dual-stack endpoint.
 *
 * The message carries the kind, the time, a link to the submission in the admin app, and only facts that are not
 * visitor free text: the listed clinic's directory name and the correction reasons. A
 * submission is unmoderated public input, so its doctor name, Maps link, and notes stay
 * out of Slack.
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

/** The submission in the admin app. Keep in sync with apps/admin/utils/moderationRoutes.ts `submissionPath`. */
export function submissionModerationUrl(submissionId: string): string {
    return `${adminOrigin()}/submissions/${encodeURIComponent(submissionId)}`
}

/** What the Slack notice may say about a new submission. Never visitor free text. */
export interface SubmissionNotice {
    id: string
    kind: SubmissionKindEnum
    /** ISO time the submission was stored. */
    createdDate: string
    /** Directory name (English) of the clinic the submission names, when it names a listed one. */
    facilityName?: string | null
    /** A correction's reasons. Fixed enum values, not visitor text. */
    correctionReasons?: readonly FacilityCorrectionReason[] | null
}

const CORRECTION_REASON_LABELS: Record<FacilityCorrectionReason, string> = {
    [FacilityCorrectionReason.Closed]: 'Closed or moved',
    [FacilityCorrectionReason.Duplicate]: 'Duplicate listing',
    [FacilityCorrectionReason.Other]: 'Other (see notes)',
    [FacilityCorrectionReason.WrongCity]: 'Wrong address or city',
    [FacilityCorrectionReason.WrongContact]: 'Wrong phone or website',
    [FacilityCorrectionReason.WrongLanguages]: 'Wrong languages',
    [FacilityCorrectionReason.WrongPayment]: 'Wrong payment or insurance'
}

const JAPAN_TIME = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tokyo',
    dateStyle: 'medium',
    timeStyle: 'short'
})

/** Slack treats <, > and & as markup, so a directory name cannot break the link syntax. */
function slackText(text: string): string {
    return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

/** Submission time in Japan time, the moderators' working time zone. */
export function submissionNoticeTime(createdDate: string): string | undefined {
    const created = new Date(createdDate)
    return Number.isNaN(created.getTime()) ? undefined : `${JAPAN_TIME.format(created)} JST`
}

function clinicLine(notice: SubmissionNotice): string {
    const name = notice.facilityName?.trim() ?? ''

    if (name !== '') {
        return `*Clinic:* ${slackText(name)}`
    }
    return notice.kind === SUBMISSION_KIND.CORRECTION ? '*Clinic:* unknown' : '*Clinic:* not listed yet (Maps link)'
}

function noticeLines(notice: SubmissionNotice): string[] {
    const lines = [clinicLine(notice)]
    const reasons = notice.correctionReasons ?? []

    if (notice.kind === SUBMISSION_KIND.CORRECTION && reasons.length > 0) {
        lines.push(`*Reported:* ${reasons.map(reason => CORRECTION_REASON_LABELS[reason]).join(', ')}`)
    }
    const time = submissionNoticeTime(notice.createdDate)
    if (time !== undefined) {
        lines.push(`*Submitted:* ${time}`)
    }
    lines.push(`*<${submissionModerationUrl(notice.id)}|Open submission in admin →>*`)
    return lines
}

/** An AWS Chatbot custom notification. Chatbot renders `description` as Slack markdown. */
export function submissionChatbotMessage(notice: SubmissionNotice): string {
    const title = notice.kind === SUBMISSION_KIND.CORRECTION
        ? ':memo: Clinic correction'
        : ':inbox_tray: New doctor submission'
    return JSON.stringify({
        version: '1.0',
        source: 'custom',
        content: {
            textType: 'client-markdown',
            title,
            description: noticeLines(notice).join('\n')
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
export async function notifySlackOfSubmission(notice: SubmissionNotice): Promise<boolean> {
    const topic = submissionsTopic()

    if (topic === undefined || envVariables.isTestingEnvironment()) {
        return false
    }

    try {
        await snsClient(topic.region).send(
            new PublishCommand({ TopicArn: topic.arn, Message: submissionChatbotMessage(notice) }),
            { abortSignal: AbortSignal.timeout(SNS_TIMEOUT_MS) }
        )
        return true
    } catch (error) {
        // Log the error kind only. The id is not personal data.
        logger.warn(`Slack submission notice for ${notice.id} failed: ${error instanceof Error ? error.name : 'unknown'}`)
        return false
    }
}
