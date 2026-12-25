import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App, Stack } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam'
import { SMS_SENDER_ROLE_NAME, SNS_ARN_PATTERN, SmsSenderRole, smsPublishStatement } from '../lib/smsPublishPolicy.js'

type PolicyDocument = { Statement: Array<Record<string, unknown>> }

function senderStack() {
    const stack = new Stack(new App(), 'TestSms', { env: { account: '111111111111', region: 'ap-northeast-1' } })
    const api = new Role(stack, 'Api', { assumedBy: new ServicePrincipal('lambda.amazonaws.com') })
    const sender = new SmsSenderRole(stack, 'SmsSender', { assumedBy: api, region: stack.region })
    return { template: Template.fromStack(stack), stack, api, sender }
}

/** Every statement in the policies attached to one role, by its logical id. */
function statementsFor(template: Template, roleLogicalId: string): Array<Record<string, unknown>> {
    return Object.values(template.findResources('AWS::IAM::Policy'))
        .map(resource => resource as { Properties: { Roles: Array<{ Ref: string }>, PolicyDocument: PolicyDocument } })
        .filter(resource => resource.Properties.Roles.some(role => role.Ref === roleLogicalId))
        .flatMap(resource => resource.Properties.PolicyDocument.Statement)
}

describe('smsPublishStatement', () => {
    it('allows publishing outside every SNS ARN, in one region only', () => {
        const statement: unknown = smsPublishStatement('ap-northeast-1').toStatementJson()
        assert.deepEqual(statement, {
            Action: 'sns:Publish',
            Condition: { StringEquals: { 'aws:RequestedRegion': 'ap-northeast-1' } },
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

describe('SmsSenderRole', () => {
    it('trusts only the API role, for sessions of at most an hour', () => {
        const { template, stack, api } = senderStack()
        const roles = template.findResources('AWS::IAM::Role', { Properties: { RoleName: SMS_SENDER_ROLE_NAME } })
        const [sender] = Object.values(roles) as Array<{
            Properties: { MaxSessionDuration: number, AssumeRolePolicyDocument: PolicyDocument }
        }>
        assert.ok(sender)
        assert.equal(sender.Properties.MaxSessionDuration, 3600)
        assert.deepEqual(sender.Properties.AssumeRolePolicyDocument.Statement, [{
            Action: 'sts:AssumeRole',
            Effect: 'Allow',
            Principal: { AWS: { 'Fn::GetAtt': [stack.getLogicalId(api.node.defaultChild as never), 'Arn'] } },
        }])
    })

    it('holds the SMS publish, and the API role may only assume it', () => {
        const { template, stack, api, sender } = senderStack()
        const senderStatements = statementsFor(template, stack.getLogicalId(sender.role.node.defaultChild as never))
        assert.deepEqual(senderStatements, [smsPublishStatement('ap-northeast-1').toStatementJson()])
        const apiStatements = statementsFor(template, stack.getLogicalId(api.node.defaultChild as never))
        assert.deepEqual(apiStatements, [{
            Action: 'sts:AssumeRole',
            Effect: 'Allow',
            Resource: { 'Fn::GetAtt': [stack.getLogicalId(sender.role.node.defaultChild as never), 'Arn'] },
        }])
    })
})
