import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { App } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import {
    AmplifySiteStack,
    type AmplifySiteStackProps,
    amplifyCustomHeaders,
    SECURITY_HEADERS
} from '../lib/amplifySiteStack.js'
import { amplifyAppIdParameterName } from '../lib/environment.js'

type Statement = { Action: string | string[], Resource: unknown }

function secondApp(overrides: Partial<AmplifySiteStackProps> = {}) {
    const stack = new AmplifySiteStack(new App(), 'TestSite', {
        env: { account: '111111111111', region: 'ap-northeast-1' },
        appName: 'findadoc-test',
        appDescription: 'test app',
        branchDescription: 'test branch',
        domainName: 'example.test',
        subdomainPrefixes: ['test'],
        branchName: 'main',
        packageName: '@findadoc/test',
        outputDirectory: 'apps/test/.output/public',
        customRules: [],
        headerRules: [{ pattern: '/x', headers: [{ key: 'Cache-Control', value: 'no-store' }] }],
        repository: 'owner/repo',
        subjectPrefix: 'repo:owner/repo',
        deployRoleName: 'test-deploy',
        previewRoleName: 'test-preview',
        ...overrides
    })
    return Template.fromStack(stack)
}

function policyStatements(template: Template, roleId: string): Statement[] {
    const policies = Object.values(template.findResources('AWS::IAM::Policy')) as Array<{
        Properties: { Roles: Array<{ Ref: string }>, PolicyDocument: { Statement: Statement[] } }
    }>
    const policy = policies.find(candidate => candidate.Properties.Roles.some(role => role.Ref.startsWith(roleId)))
    assert.ok(policy, `no policy for ${roleId}`)
    return policy.Properties.PolicyDocument.Statement
}

describe('AmplifySiteStack', () => {
    it('scopes the deploy and preview roles to its own app, not every Amplify app', () => {
        const template = secondApp()
        for (const roleId of ['DeployRole', 'PreviewRole']) {
            for (const statement of policyStatements(template, roleId)) {
                const resource = JSON.stringify(statement.Resource)
                if (statement.Action === 'amplify:ListApps') {
                    assert.equal(statement.Resource, '*')
                    continue
                }
                assert.ok(!resource.includes('apps/*'), `${roleId} reaches every app: ${resource}`)
                assert.ok(resource.includes('"WebApp","AppId"'), `${roleId} is not scoped to its app: ${resource}`)
            }
        }
    })

    it('lets only the preview role create and delete branches, and only pr-* branches', () => {
        const template = secondApp()
        for (const action of ['amplify:CreateBranch', 'amplify:DeleteBranch']) {
            const granting = (roleId: string) => policyStatements(template, roleId)
                .filter(statement => [statement.Action].flat().includes(action))
            assert.equal(granting('DeployRole').length, 0, `deploy role has ${action}`)
            const previewStatements = granting('PreviewRole')
            assert.equal(previewStatements.length, 1, `preview role lacks ${action}`)
            assert.ok(JSON.stringify(previewStatements[0].Resource).includes('/branches/pr-*'), action)
        }
    })

    it('refuses a production branch named like a preview', () => {
        assert.throws(() => secondApp({ branchName: 'pr-42' }), /reserved for pull request previews/)
    })

    it('outputs only the hostnames it maps', () => {
        const outputs = Object.keys(secondApp().toJSON().Outputs as Record<string, unknown>)
        assert.ok(outputs.includes('SubdomainUrls'))
        assert.ok(!outputs.includes('ApexUrl'))
        assert.ok(!outputs.includes('WildcardName'))
    })

    it('sends the security headers on every path of every app', () => {
        const template = secondApp()
        const app = Object.values(template.findResources('AWS::Amplify::App'))[0] as {
            Properties: { Name: string, CustomHeaders: string }
        }
        assert.equal(app.Properties.Name, 'findadoc-test')
        for (const { key } of SECURITY_HEADERS) {
            assert.ok(app.Properties.CustomHeaders.includes(`- key: '${key}'`), key)
        }
    })

    it('publishes its app id in SSM, where the API stack reads it', () => {
        secondApp().hasResourceProperties('AWS::SSM::Parameter', {
            Name: amplifyAppIdParameterName('findadoc-test'),
            Type: 'String',
            Value: { 'Fn::GetAtt': [Match.stringLikeRegexp('^WebApp'), 'AppId'] }
        })
        assert.equal(amplifyAppIdParameterName('findadoc-test'), '/findadoc/amplify/findadoc-test/app-id')
    })

    it('builds only its own package', () => {
        const template = secondApp()
        const app = Object.values(template.findResources('AWS::Amplify::App'))[0] as {
            Properties: { BuildSpec: string }
        }
        assert.match(app.Properties.BuildSpec, /pnpm --filter @findadoc\/test build/)
        assert.match(app.Properties.BuildSpec, /baseDirectory: apps\/test\/\.output\/public/)
        assert.doesNotMatch(app.Properties.BuildSpec, /@findadoc\/web build/)
    })
})

describe('amplifyCustomHeaders', () => {
    it('puts the app rules first and the security headers last, on **', () => {
        const headers = amplifyCustomHeaders([{ pattern: '/a', headers: [{ key: 'X-A', value: "it's" }] }])
        assert.ok(headers.indexOf("pattern: '/a'") < headers.indexOf("pattern: '**'"))
        assert.ok(headers.includes("value: 'it''s'"))
        assert.ok(headers.trimEnd().endsWith(`value: '${SECURITY_HEADERS.at(-1)?.value.replaceAll("'", "''")}'`))
    })
})
