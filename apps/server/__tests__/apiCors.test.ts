import { describe, expect, it } from 'vitest'
import { isAllowedApiOrigin } from '../src/apiCors.js'

const OUR_APP = 'd3o8dt1mgc3ta1'
const SECOND_APP = 'd2abc3def4ghij'
const production = { isLocal: false, websiteURL: 'https://www.findadoc.jp', amplifyAppIds: [OUR_APP] }

describe('API CORS origins', () => {
    it('allows the production site and our Amplify app\'s main and pull request branches', () => {
        expect(isAllowedApiOrigin('https://www.findadoc.jp', production)).toBe(true)
        expect(isAllowedApiOrigin('https://findadoc.jp', production)).toBe(true)
        expect(isAllowedApiOrigin(`https://main.${OUR_APP}.amplifyapp.com`, production)).toBe(true)
        expect(isAllowedApiOrigin(`https://pr-12.${OUR_APP}.amplifyapp.com`, production)).toBe(true)
    })

    it('refuses main and pull request branches of an Amplify app that is not ours', () => {
        expect(isAllowedApiOrigin('https://main.d1m7bkiki6tdw1.amplifyapp.com', production)).toBe(false)
        expect(isAllowedApiOrigin('https://pr-12.d1m7bkiki6tdw1.amplifyapp.com', production)).toBe(false)
        expect(isAllowedApiOrigin(`https://main.${OUR_APP}x.amplifyapp.com`, production)).toBe(false)
        expect(isAllowedApiOrigin(`https://main.x${OUR_APP}.amplifyapp.com`, production)).toBe(false)
        expect(isAllowedApiOrigin(`https://main.a.${OUR_APP}.amplifyapp.com`, production)).toBe(false)
    })

    it('allows main and pull request branches of a second configured Amplify app', () => {
        const twoApps = { ...production, amplifyAppIds: [OUR_APP, SECOND_APP] }
        expect(isAllowedApiOrigin(`https://main.${SECOND_APP}.amplifyapp.com`, twoApps)).toBe(true)
        expect(isAllowedApiOrigin(`https://pr-7.${SECOND_APP}.amplifyapp.com`, twoApps)).toBe(true)
        expect(isAllowedApiOrigin(`https://main.${OUR_APP}.amplifyapp.com`, twoApps)).toBe(true)
        expect(isAllowedApiOrigin(`https://main.${SECOND_APP}.amplifyapp.com`, production)).toBe(false)
    })

    it('allows no Amplify origin when no app ids are configured', () => {
        const noApps = { ...production, amplifyAppIds: [] }
        expect(isAllowedApiOrigin(`https://main.${OUR_APP}.amplifyapp.com`, noApps)).toBe(false)
        expect(isAllowedApiOrigin(`https://pr-12.${OUR_APP}.amplifyapp.com`, noApps)).toBe(false)
        expect(isAllowedApiOrigin('https://main..amplifyapp.com', { ...production, amplifyAppIds: [''] })).toBe(false)
        expect(isAllowedApiOrigin('https://www.findadoc.jp', noApps)).toBe(true)
    })

    it('matches an app id literally, not as a pattern', () => {
        const wildcard = { ...production, amplifyAppIds: ['d.*'] }
        expect(isAllowedApiOrigin(`https://main.${OUR_APP}.amplifyapp.com`, wildcard)).toBe(false)
        expect(isAllowedApiOrigin('https://main.d.*.amplifyapp.com', wildcard)).toBe(true)
    })

    it('allows main and pull request branches of a second Amplify app', () => {
        expect(isAllowedApiOrigin('https://main.d2abc3def4ghij.amplifyapp.com', production)).toBe(true)
        expect(isAllowedApiOrigin('https://pr-7.d2abc3def4ghij.amplifyapp.com', production)).toBe(true)
    })

    it('rejects other Amplify branches, lookalike hosts, and retired Netlify hosts', () => {
        expect(isAllowedApiOrigin(`https://dev.${OUR_APP}.amplifyapp.com`, production)).toBe(false)
        expect(isAllowedApiOrigin(`http://pr-12.${OUR_APP}.amplifyapp.com`, production)).toBe(false)
        expect(isAllowedApiOrigin(`https://pr-12.${OUR_APP}.amplifyapp.com.evil.example`, production)).toBe(false)
        expect(isAllowedApiOrigin('https://pr-12.not-an-app.amplifyapp.com', production)).toBe(false)
        expect(isAllowedApiOrigin('https://findadoc-monorepo-web.netlify.app', production)).toBe(false)
        expect(isAllowedApiOrigin('https://deploy-preview-12--findadoc-monorepo-web.netlify.app', production)).toBe(false)
        expect(isAllowedApiOrigin(undefined, production)).toBe(false)
    })

    it('allows every hostname we own under findadoc.jp', () => {
        expect(isAllowedApiOrigin('https://multilingual-online-clinic.findadoc.jp', production)).toBe(true)
        expect(isAllowedApiOrigin('https://api.findadoc.jp', production)).toBe(true)
        expect(isAllowedApiOrigin('https://docs.findadoc.jp', production)).toBe(true)
        expect(isAllowedApiOrigin('http://multilingual-online-clinic.findadoc.jp', production)).toBe(false)
        expect(isAllowedApiOrigin('https://a.multilingual-online-clinic.findadoc.jp', production)).toBe(false)
        expect(isAllowedApiOrigin('https://multilingual-online-clinic.findadoc.jp.evil.example', production)).toBe(false)
        expect(isAllowedApiOrigin('https://-bad.findadoc.jp', production)).toBe(false)
        expect(isAllowedApiOrigin('https://Clinic.findadoc.jp', production)).toBe(false)
        expect(isAllowedApiOrigin('https://multilingual-online-clinic.findadoc.jp:8443', production)).toBe(false)
    })

    it('allows a local browser only outside production', () => {
        const local = { isLocal: true, websiteURL: undefined, amplifyAppIds: [] }
        expect(isAllowedApiOrigin('http://localhost:3000', production)).toBe(false)
        expect(isAllowedApiOrigin('http://localhost:4242', production)).toBe(false)
        expect(isAllowedApiOrigin('http://127.0.0.1:4242', production)).toBe(false)
        expect(isAllowedApiOrigin('http://localhost:3000', local)).toBe(true)
        expect(isAllowedApiOrigin('http://localhost:4242', local)).toBe(true)
        expect(isAllowedApiOrigin('http://127.0.0.1:4242', local)).toBe(true)
        expect(isAllowedApiOrigin('http://localhost:5173', production)).toBe(false)
        expect(isAllowedApiOrigin('http://localhost:5173', local)).toBe(true)
        expect(isAllowedApiOrigin('http://multilingual-online-clinic.localhost:3000', production)).toBe(false)
        expect(isAllowedApiOrigin('http://multilingual-online-clinic.localhost:3000', local)).toBe(true)
        expect(isAllowedApiOrigin('http://a.b.localhost:3000', local)).toBe(false)
    })
})
