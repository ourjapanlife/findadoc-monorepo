import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { ADMIN_CONTENT_SECURITY_POLICY, AdminStack, adminRules } from '../lib/adminStack.js'
import { SECURITY_HEADERS } from '../lib/amplifySiteStack.js'

function adminApp() {
    const stack = new AdminStack(new App(), 'TestAdmin', {
        env: { account: '111111111111', region: 'ap-northeast-1' },
        domainName: 'findadoc.jp',
        branchName: 'main',
        repository: 'owner/repo',
        subjectPrefix: 'repo:owner/repo',
        deployRoleName: 'test-admin-deploy',
        previewRoleName: 'test-admin-preview',
    })
    const template = Template.fromStack(stack)
    const app = Object.values(template.findResources('AWS::Amplify::App'))[0] as {
        Properties: { Name: string, BuildSpec: string, CustomHeaders: string }
    }
    return { template, app: app.Properties }
}

describe('AdminStack', () => {
    it('serves only admin.findadoc.jp, not the apex or the wildcard', () => {
        const { template } = adminApp()
        const domain = Object.values(template.findResources('AWS::Amplify::Domain'))[0] as {
            Properties: { SubDomainSettings: Array<{ Prefix: string }> }
        }
        assert.deepEqual(domain.Properties.SubDomainSettings.map(setting => setting.Prefix), ['admin'])
    })

    it('builds and publishes only the admin app', () => {
        const { app } = adminApp()
        assert.equal(app.Name, 'findadoc-admin')
        assert.match(app.BuildSpec, /pnpm --filter @findadoc\/admin build/)
        assert.match(app.BuildSpec, /baseDirectory: apps\/admin\/\.output\/public/)
    })

    it('sends the strict policy in place of the site default, once', () => {
        const { app } = adminApp()
        const policies = app.CustomHeaders.match(/- key: 'Content-Security-Policy'/g) ?? []
        assert.equal(policies.length, 1)
        assert.ok(app.CustomHeaders.includes(ADMIN_CONTENT_SECURITY_POLICY.replaceAll("'", "''")))
        for (const { key } of SECURITY_HEADERS) {
            assert.ok(app.CustomHeaders.includes(`- key: '${key}'`), key)
        }
    })

    it('allows scripts from its own origin only, and no other site may frame it', () => {
        const directives = new Map(ADMIN_CONTENT_SECURITY_POLICY.split('; ').map(directive => {
            const [name = '', ...values] = directive.split(' ')
            return [name, values]
        }))
        assert.deepEqual(directives.get('script-src'), ["'self'"])
        assert.deepEqual(directives.get('default-src'), ["'none'"])
        assert.deepEqual(directives.get('frame-ancestors'), ["'none'"])
        assert.ok(!ADMIN_CONTENT_SECURITY_POLICY.includes('unsafe-eval'))
    })

    it('marks every response noindex', () => {
        const { app } = adminApp()
        assert.ok(app.CustomHeaders.includes("- key: 'X-Robots-Tag'\n        value: 'noindex, nofollow'"))
    })

    it('serves the app shell for a client route and the 404 page for a missing file', () => {
        const [shell, missing] = adminRules()
        assert.deepEqual(shell, { source: '</^[^.]+$/>', target: '/200.html', status: '200' })
        assert.deepEqual(missing, { source: '/<*>', target: '/404.html', status: '404-200' })
    })
})
