import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { fromTemporaryCredentials } from '@aws-sdk/credential-providers'
import { envVariables } from '../../utils/environmentVariables.js'
import { logger } from '../logger.js'
import { writeSmsPreview } from '../email/emailPreview.js'

/**
 * Patient text messages through Amazon SNS, published straight to a phone number.
 *
 * SNS has a dual-stack endpoint, which the API VPC needs because it has no IPv4 NAT.
 * Messages are Transactional, so carriers route them as notices, not marketing. The API role
 * holds no SNS publish: it assumes the SMS sender role (SMS_SENDER_ROLE_ARN) through STS's
 * dual-stack endpoint, and the SDK keeps those credentials until shortly before they expire.
 */

export type OutboundSms = {
    /** E.164, from toSmsE164. */
    to: string
    body: string
    bookingId: string
}

const SNS_SMS_TIMEOUT_MS = 5000
// SNS refuses a sender ID that is not 1 to 11 letters, digits, or hyphens with at least one letter.
const SENDER_ID = /^(?=.*[A-Za-z])[A-Za-z0-9-]{1,11}$/

let cachedClient: { key: string, client: SNSClient } | undefined

/** Credentials from the SMS sender role, or undefined for the SDK's default chain. */
function senderCredentials(region: string, roleArn: string) {
    if (roleArn === '') {
        return undefined
    }
    return fromTemporaryCredentials({
        params: { RoleArn: roleArn, RoleSessionName: 'booking-sms', DurationSeconds: 3600 },
        clientConfig: { region, endpoint: `https://sts.${region}.api.aws` }
    })
}

/** The SNS client for this region and sender role, made once and reused. */
export function snsClient(region: string, roleArn: string): SNSClient {
    const key = `${region} ${roleArn}`
    if (cachedClient?.key !== key) {
        const credentials = senderCredentials(region, roleArn)
        cachedClient = {
            key,
            client: new SNSClient({
                region,
                endpoint: `https://sns.${region}.api.aws`,
                ...(credentials === undefined ? {} : { credentials })
            })
        }
    }
    return cachedClient.client
}

/** The configured sender ID, or undefined when it is unset or not one SNS takes. */
export function smsSenderId(): string | undefined {
    const senderId = envVariables.smsSenderId()?.trim() ?? ''
    return SENDER_ID.test(senderId) ? senderId : undefined
}

async function logInsteadOfSending(message: OutboundSms): Promise<'logged'> {
    // The text holds the patient's private manage link, so it is never logged. Local runs write
    // it to the gitignored preview folder instead; production and tests never do.
    const previewPath = envVariables.isProduction() || envVariables.isTestingEnvironment()
        ? null
        : await writeSmsPreview(message.bookingId, message.body).catch(() => null)
    logger.info('Booking SMS logged (SNS SMS not configured)', {
        bookingId: message.bookingId,
        bodyLength: message.body.length,
        ...(previewPath === null ? {} : { previewPath })
    })
    return 'logged'
}

/**
 * Sends through SNS when SMS_REGION is set. Local and CI log that a text was due, never the text.
 * Throws when SNS refuses, like sendTransactionalEmail; the caller logs and carries on.
 */
export async function sendTransactionalSms(message: OutboundSms): Promise<'sent' | 'logged'> {
    const region = envVariables.smsRegion()?.trim() ?? ''
    if (region === '' || envVariables.isTestingEnvironment()) {
        return logInsteadOfSending(message)
    }
    const senderId = smsSenderId()
    const roleArn = envVariables.smsSenderRoleArn()?.trim() ?? ''
    await snsClient(region, roleArn).send(new PublishCommand({
        PhoneNumber: message.to,
        Message: message.body,
        MessageAttributes: {
            'AWS.SNS.SMS.SMSType': { DataType: 'String', StringValue: 'Transactional' },
            ...(senderId === undefined
                ? {}
                : { 'AWS.SNS.SMS.SenderID': { DataType: 'String', StringValue: senderId } })
        }
    }), { abortSignal: AbortSignal.timeout(SNS_SMS_TIMEOUT_MS) })
    return 'sent'
}
