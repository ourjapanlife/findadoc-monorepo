import { afterEach, describe, expect, it, vi } from 'vitest'
import { faker } from '@faker-js/faker'
import { SNSClient } from '@aws-sdk/client-sns'

const SENDER_CREDENTIALS = vi.hoisted(() => ({ accessKeyId: 'sender', secretAccessKey: 'sender' }))
const fromTemporaryCredentials = vi.hoisted(() => vi.fn(() => async () => SENDER_CREDENTIALS))
vi.mock('@aws-sdk/credential-providers', () => ({ fromTemporaryCredentials }))

// The shared test setup loads the API, and with it the real client, before this mock applies.
vi.resetModules()
const { sendTransactionalSms, snsClient } = await import('../src/sms/snsSmsClient.js')

const REGION = 'ap-northeast-1'

function senderRoleArn(): string {
    return `arn:aws:iam::${faker.string.numeric(12)}:role/findadoc-booking-sms-sender`
}

describe('SNS SMS sender role', () => {
    afterEach(() => {
        vi.unstubAllEnvs()
        vi.restoreAllMocks()
        fromTemporaryCredentials.mockClear()
    })

    it('texts with the sender role, assumed through the dual-stack STS endpoint', async () => {
        const roleArn = senderRoleArn()
        const client = snsClient(REGION, roleArn)

        expect(fromTemporaryCredentials).toHaveBeenCalledWith({
            params: { RoleArn: roleArn, RoleSessionName: 'booking-sms', DurationSeconds: 3600 },
            clientConfig: { region: REGION, endpoint: `https://sts.${REGION}.api.aws` }
        })
        await expect(client.config.credentials()).resolves.toMatchObject(SENDER_CREDENTIALS)
    })

    it('reuses one client, and one set of credentials, for every text', () => {
        const roleArn = senderRoleArn()
        expect(snsClient(REGION, roleArn)).toBe(snsClient(REGION, roleArn))
        expect(fromTemporaryCredentials).toHaveBeenCalledTimes(1)
    })

    it('uses the default credentials when no sender role is set, as on a laptop', () => {
        snsClient(REGION, '')
        expect(fromTemporaryCredentials).not.toHaveBeenCalled()
    })

    it('sends through the role named in SMS_SENDER_ROLE_ARN', async () => {
        const roleArn = senderRoleArn()
        vi.stubEnv('SMS_REGION', REGION)
        vi.stubEnv('SMS_SENDER_ROLE_ARN', roleArn)
        vi.stubEnv('TEST_ENABLED', 'false')
        const send = vi.spyOn(SNSClient.prototype, 'send').mockImplementation(async () => ({ MessageId: 'fake' }))

        await expect(sendTransactionalSms({
            to: '+819012345678',
            body: faker.lorem.sentence(),
            bookingId: faker.string.uuid()
        })).resolves.toBe('sent')

        expect(send).toHaveBeenCalledTimes(1)
        expect(fromTemporaryCredentials).toHaveBeenCalledWith(expect.objectContaining({
            params: expect.objectContaining({ RoleArn: roleArn })
        }))
    })
})
