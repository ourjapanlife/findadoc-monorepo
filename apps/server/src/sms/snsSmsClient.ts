import { PublishCommand, SNSClient } from '@aws-sdk/client-sns'
import { envVariables } from '../../utils/environmentVariables.js'
import { logger } from '../logger.js'

/**
 * Patient text messages through Amazon SNS, published straight to a phone number.
 *
 * SNS has a dual-stack endpoint, which the API VPC needs because it has no IPv4 NAT.
 * Messages are Transactional, so carriers route them as notices, not marketing.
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

let cachedClient: { region: string, client: SNSClient } | undefined

function snsClient(region: string): SNSClient {
    if (cachedClient?.region !== region) {
        cachedClient = {
            region,
            client: new SNSClient({ region, endpoint: `https://sns.${region}.api.aws` })
        }
    }
    return cachedClient.client
}

/** The configured sender ID, or undefined when it is unset or not one SNS takes. */
export function smsSenderId(): string | undefined {
    const senderId = envVariables.smsSenderId()?.trim() ?? ''
    return SENDER_ID.test(senderId) ? senderId : undefined
}

function logInsteadOfSending(message: OutboundSms): 'logged' {
    logger.info('Booking SMS logged (SNS SMS not configured)', {
        bookingId: message.bookingId,
        bodyLength: message.body.length,
        // Local runs need the body to follow the manage link. Production never logs it.
        ...(envVariables.isProduction() ? {} : { smsBody: message.body })
    })
    return 'logged'
}

/**
 * Sends through SNS when SMS_REGION is set. Local and CI log the text instead.
 * Throws when SNS refuses, like sendTransactionalEmail; the caller logs and carries on.
 */
export async function sendTransactionalSms(message: OutboundSms): Promise<'sent' | 'logged'> {
    const region = envVariables.smsRegion()?.trim() ?? ''
    if (region === '' || envVariables.isTestingEnvironment()) {
        return logInsteadOfSending(message)
    }
    const senderId = smsSenderId()
    await snsClient(region).send(new PublishCommand({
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
