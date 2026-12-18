import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App, Stack } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { Code, Function, Runtime } from 'aws-cdk-lib/aws-lambda'
import { CLAIM_DOCUMENT_MAX_AGE_DAYS, CLAIM_DOCUMENT_PREFIX, UploadsStack } from '../lib/uploadsStack.js'

const env = { account: '111111111111', region: 'ap-northeast-1' }

function uploadsTemplate(): Template {
    const app = new App()
    const functions = new Stack(app, 'TestFunctions', { env })
    const fn = (id: string) => new Function(functions, id, {
        runtime: Runtime.NODEJS_24_X,
        handler: 'index.handler',
        code: Code.fromInline('exports.handler = async () => {}'),
    })
    const stack = new UploadsStack(app, 'TestUploads', {
        env,
        apiFunction: fn('Api'),
        purgeFunction: fn('Purge'),
    })
    return Template.fromStack(stack)
}

type PolicyResource = {
    Properties: {
        PolicyName: string
        PolicyDocument: { Statement: Array<{ Action: string | string[], Resource: unknown }> }
    }
}

/** Each statement's actions and the object prefixes it covers, by policy name. */
function statements(template: Template, policyName: string): Array<{ actions: string[], prefixes: string[] }> {
    const policy = Object.values(template.findResources('AWS::IAM::Policy'))
        .map(resource => resource as PolicyResource)
        .find(resource => resource.Properties.PolicyName === policyName)
    assert.ok(policy, `policy ${policyName}`)
    return policy.Properties.PolicyDocument.Statement.map(statement => ({
        actions: [statement.Action].flat(),
        prefixes: [statement.Resource].flat().map(resource => {
            const joined = JSON.stringify(resource)
            return /\/(uploads\/[^"*]*)\*/.exec(joined)?.[1] ?? joined
        }),
    }))
}

describe('UploadsStack', () => {
    it('lets the API delete claim documents and nothing else', () => {
        const deletes = statements(uploadsTemplate(), 'findadoc-api-uploads')
            .filter(statement => statement.actions.includes('s3:DeleteObject'))
        assert.deepEqual(deletes, [{ actions: ['s3:DeleteObject'], prefixes: [CLAIM_DOCUMENT_PREFIX] }])
    })

    it('lets the purge delete booking uploads and claim documents only', () => {
        assert.deepEqual(statements(uploadsTemplate(), 'findadoc-booking-purge'), [{
            actions: ['s3:DeleteObject'],
            prefixes: ['uploads/booking/', CLAIM_DOCUMENT_PREFIX],
        }])
    })

    it('expires claim documents no database row points at', () => {
        const bucket = Object.values(uploadsTemplate().findResources('AWS::S3::Bucket'))[0] as {
            Properties: { LifecycleConfiguration: { Rules: Array<{ Id: string, Prefix?: string, ExpirationInDays?: number }> } }
        }
        const rule = bucket.Properties.LifecycleConfiguration.Rules.find(item => item.Id === 'expire-claim-documents')
        assert.equal(rule?.Prefix, CLAIM_DOCUMENT_PREFIX)
        assert.equal(rule?.ExpirationInDays, CLAIM_DOCUMENT_MAX_AGE_DAYS)
    })
})
