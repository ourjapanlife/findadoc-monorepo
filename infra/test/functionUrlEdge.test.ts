import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App, Stack } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { securityHeadersPolicy } from '../lib/functionUrlEdge.js'

describe('securityHeadersPolicy', () => {
    it('sends HSTS, nosniff, no framing and no referrer, overriding the origin', () => {
        const stack = new Stack(new App(), 'Test')
        securityHeadersPolicy(stack, 'Headers', 'findadoc-api')
        const policies = Template.fromStack(stack).findResources('AWS::CloudFront::ResponseHeadersPolicy')
        const config = Object.values(policies)[0]?.Properties?.ResponseHeadersPolicyConfig
        assert.equal(config.Name, 'findadoc-api-security-headers')
        const security = config.SecurityHeadersConfig
        assert.deepEqual(security.StrictTransportSecurity, {
            AccessControlMaxAgeSec: 31536000,
            IncludeSubdomains: true,
            Override: true
        })
        assert.deepEqual(security.ContentTypeOptions, { Override: true })
        assert.deepEqual(security.FrameOptions, { FrameOption: 'DENY', Override: true })
        assert.deepEqual(security.ReferrerPolicy, { ReferrerPolicy: 'no-referrer', Override: true })
    })
})
