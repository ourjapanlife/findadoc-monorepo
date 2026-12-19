import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { SNS_ARN_PATTERN, smsPublishStatement } from '../lib/smsPublishPolicy.js'

describe('smsPublishStatement', () => {
    it('allows publishing outside every SNS ARN, so only a phone number can be texted', () => {
        const statement: unknown = smsPublishStatement().toStatementJson()
        assert.deepEqual(statement, {
            Action: 'sns:Publish',
            Effect: 'Allow',
            NotResource: SNS_ARN_PATTERN,
        })
    })

    it('covers every topic and push endpoint ARN with its pattern', () => {
        const pattern = new RegExp(`^${SNS_ARN_PATTERN.split('*').map(part => part.replace(/[.:]/g, '\\$&')).join('.*')}$`)
        for (const arn of [
            'arn:aws:sns:ap-northeast-1:111111111111:findadoc-submissions',
            'arn:aws:sns:us-east-1:222222222222:other-topic',
            'arn:aws:sns:ap-northeast-1:111111111111:endpoint/GCM/app/0f0e',
            'arn:aws:sns:ap-northeast-1:111111111111:app/APNS/app',
        ]) {
            assert.match(arn, pattern)
        }
    })
})
