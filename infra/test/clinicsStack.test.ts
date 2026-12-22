import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { CLINICS_CONTENT_SECURITY_POLICY, ClinicsStack, UPLOADS_ORIGIN, clinicsRules } from '../lib/clinicsStack.js'
import { SECURITY_HEADERS } from '../lib/amplifySiteStack.js'

function clinicsApp() {
    const stack = new ClinicsStack(new App(), 'TestClinics', {
        env: { account: '111111111111', region: 'ap-northeast-1' },
        domainName: 'findadoc.jp',
        branchName: 'main',
        repository: 'owner/repo',
        subjectPrefix: 'repo:owner/repo',
        deployRoleName: 'test-clinics-deploy',
        previewRoleName: 'test-clinics-preview',
    })
    const template = Template.fromStack(stack)
    const app = Object.values(template.findResources('AWS::Amplify::App'))[0] as {
        Properties: { Name: string, BuildSpec: string, CustomHeaders: string }
    }
    return { template, app: app.Properties }
}

function directives(): Map<string, string[]> {
    return new Map(CLINICS_CONTENT_SECURITY_POLICY.split('; ').map(directive => {
        const [name = '', ...values] = directive.split(' ')
        return [name, values]
    }))
}

describe('ClinicsStack', () => {
    it('serves only clinics.findadoc.jp, not the apex or the wildcard', () => {
        const { template } = clinicsApp()
        const domain = Object.values(template.findResources('AWS::Amplify::Domain'))[0] as {
            Properties: { SubDomainSettings: Array<{ Prefix: string }> }
        }
        assert.deepEqual(domain.Properties.SubDomainSettings.map(setting => setting.Prefix), ['clinics'])
    })

    it('builds and publishes only the clinics app', () => {
        const { app } = clinicsApp()
        assert.equal(app.Name, 'findadoc-clinics')
        assert.match(app.BuildSpec, /pnpm --filter @findadoc\/clinics build/)
        assert.match(app.BuildSpec, /baseDirectory: apps\/clinics\/\.output\/public/)
    })

    it('sends its own policy in place of the site default, once', () => {
        const { app } = clinicsApp()
        const policies = app.CustomHeaders.match(/- key: 'Content-Security-Policy'/g) ?? []
        assert.equal(policies.length, 1)
        assert.ok(app.CustomHeaders.includes(CLINICS_CONTENT_SECURITY_POLICY.replaceAll("'", "''")))
        for (const { key } of SECURITY_HEADERS) {
            assert.ok(app.CustomHeaders.includes(`- key: '${key}'`), key)
        }
    })

    it('allows scripts from its own origin only, and no other site may frame it', () => {
        const policy = directives()
        assert.deepEqual(policy.get('script-src'), ["'self'"])
        assert.deepEqual(policy.get('default-src'), ["'none'"])
        assert.deepEqual(policy.get('frame-ancestors'), ["'none'"])
        assert.ok(!CLINICS_CONTENT_SECURITY_POLICY.includes('unsafe-eval'))
    })

    it('lets the browser show clinic logos and QR images, and upload to the bucket', () => {
        const policy = directives()
        assert.equal(UPLOADS_ORIGIN, 'https://findadoc-uploads-677501681118.s3.ap-northeast-1.amazonaws.com')
        assert.ok(policy.get('img-src')?.includes('https://www.findadoc.jp'))
        assert.ok(policy.get('img-src')?.includes(UPLOADS_ORIGIN))
        assert.ok(policy.get('img-src')?.includes('blob:'))
        assert.ok(policy.get('connect-src')?.includes(UPLOADS_ORIGIN))
        assert.ok(policy.get('connect-src')?.includes('https://api.findadoc.jp'))
    })

    it('marks every response noindex', () => {
        const { app } = clinicsApp()
        assert.ok(app.CustomHeaders.includes("- key: 'X-Robots-Tag'\n        value: 'noindex, nofollow'"))
    })

    it('serves the app shell for a clinic page and the 404 page for a missing file', () => {
        const [shell, missing] = clinicsRules()
        assert.deepEqual(shell, { source: '</^[^.]+$/>', target: '/200.html', status: '200' })
        assert.deepEqual(missing, { source: '/<*>', target: '/404.html', status: '404-200' })
    })
})
