import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { BOOK_CONTENT_SECURITY_POLICY, BookStack, bookRules } from '../lib/bookStack.js'
import { SECURITY_HEADERS } from '../lib/amplifySiteStack.js'
import { UPLOADS_ORIGIN } from '../lib/clinicsStack.js'

function bookApp() {
    const stack = new BookStack(new App(), 'TestBook', {
        env: { account: '111111111111', region: 'ap-northeast-1' },
        domainName: 'findadoc.jp',
        branchName: 'main',
        repository: 'owner/repo',
        subjectPrefix: 'repo:owner/repo',
        deployRoleName: 'test-book-deploy',
        previewRoleName: 'test-book-preview',
    })
    const template = Template.fromStack(stack)
    const app = Object.values(template.findResources('AWS::Amplify::App'))[0] as {
        Properties: { Name: string, BuildSpec: string, CustomHeaders: string }
    }
    return { template, app: app.Properties }
}

function directives(): Map<string, string[]> {
    return new Map(BOOK_CONTENT_SECURITY_POLICY.split('; ').map(directive => {
        const [name = '', ...values] = directive.split(' ')
        return [name, values]
    }))
}

describe('BookStack', () => {
    it('serves only book.findadoc.jp, not the apex or the wildcard', () => {
        const { template } = bookApp()
        const domain = Object.values(template.findResources('AWS::Amplify::Domain'))[0] as {
            Properties: { SubDomainSettings: Array<{ Prefix: string }> }
        }
        assert.deepEqual(domain.Properties.SubDomainSettings.map(setting => setting.Prefix), ['book'])
    })

    it('builds and publishes only the book app', () => {
        const { app } = bookApp()
        assert.equal(app.Name, 'findadoc-book')
        assert.match(app.BuildSpec, /pnpm --filter @findadoc\/book build/)
        assert.match(app.BuildSpec, /baseDirectory: apps\/book\/\.output\/public/)
    })

    it('sends its own policy in place of the site default, once', () => {
        const { app } = bookApp()
        const policies = app.CustomHeaders.match(/- key: 'Content-Security-Policy'/g) ?? []
        assert.equal(policies.length, 1)
        assert.ok(app.CustomHeaders.includes(BOOK_CONTENT_SECURITY_POLICY.replaceAll("'", "''")))
        for (const { key } of SECURITY_HEADERS) {
            assert.ok(app.CustomHeaders.includes(`- key: '${key}'`), key)
        }
    })

    it('allows scripts from its own origin only, no sign-in origin, and no site may frame it', () => {
        const policy = directives()
        assert.deepEqual(policy.get('script-src'), ["'self'"])
        assert.deepEqual(policy.get('default-src'), ["'none'"])
        assert.deepEqual(policy.get('frame-ancestors'), ["'none'"])
        assert.equal(policy.get('frame-src'), undefined)
        assert.ok(!BOOK_CONTENT_SECURITY_POLICY.includes('auth0'))
        assert.ok(!BOOK_CONTENT_SECURITY_POLICY.includes('unsafe-eval'))
    })

    it('lets the browser show clinic logos from the site and upload a patient\'s file to the bucket', () => {
        const policy = directives()
        assert.ok(policy.get('img-src')?.includes('https://www.findadoc.jp'))
        assert.ok(policy.get('connect-src')?.includes(UPLOADS_ORIGIN))
        assert.ok(policy.get('connect-src')?.includes('https://api.findadoc.jp'))
    })

    it('marks every response noindex', () => {
        const { app } = bookApp()
        assert.ok(app.CustomHeaders.includes("- key: 'X-Robots-Tag'\n        value: 'noindex, nofollow'"))
    })

    it('serves the app shell for a Book page or manage link and the 404 page for a missing file', () => {
        const [shell, missing] = bookRules()
        assert.deepEqual(shell, { source: '</^[^.]+$/>', target: '/200.html', status: '200' })
        assert.deepEqual(missing, { source: '/<*>', target: '/404.html', status: '404-200' })
    })
})
