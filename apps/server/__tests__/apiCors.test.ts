import { describe, expect, it } from 'vitest'
import { isAllowedApiOrigin } from '../src/apiCors.js'

const production = { isLocal: false, websiteURL: 'https://www.findadoc.jp', amplifyAppId: 'd3o8dt1mgc3ta1' }

describe('API CORS origins', () => {
    it('allows the production site and an Amplify branch for main or a pull request', () => {
        expect(isAllowedApiOrigin('https://www.findadoc.jp', production)).toBe(true)
        expect(isAllowedApiOrigin('https://findadoc.jp', production)).toBe(true)
        expect(isAllowedApiOrigin('https://main.d3o8dt1mgc3ta1.amplifyapp.com', production)).toBe(true)
        expect(isAllowedApiOrigin('https://pr-12.d3o8dt1mgc3ta1.amplifyapp.com', production)).toBe(true)
    })

    it('rejects other Amplify branches, lookalike hosts, and retired Netlify hosts', () => {
        expect(isAllowedApiOrigin('https://dev.d3o8dt1mgc3ta1.amplifyapp.com', production)).toBe(false)
        expect(isAllowedApiOrigin('http://pr-12.d3o8dt1mgc3ta1.amplifyapp.com', production)).toBe(false)
        expect(isAllowedApiOrigin('https://pr-12.d3o8dt1mgc3ta1.amplifyapp.com.evil.example', production)).toBe(false)
        expect(isAllowedApiOrigin('https://pr-12.not-an-app.amplifyapp.com', production)).toBe(false)
        expect(isAllowedApiOrigin('https://findadoc-monorepo-web.netlify.app', production)).toBe(false)
        expect(isAllowedApiOrigin('https://deploy-preview-12--findadoc-monorepo-web.netlify.app', production)).toBe(false)
        expect(isAllowedApiOrigin(undefined, production)).toBe(false)
    })

    it('refuses a main or pull request branch of another Amplify app', () => {
        expect(isAllowedApiOrigin('https://main.d0auditnotreal.amplifyapp.com', production)).toBe(false)
        expect(isAllowedApiOrigin('https://pr-12.d0other.amplifyapp.com', production)).toBe(false)
        expect(isAllowedApiOrigin('https://main.d3o8dt1mgc3ta1x.amplifyapp.com', production)).toBe(false)
    })

    it('refuses every Amplify branch when no app id is configured', () => {
        const withoutAppId = { isLocal: false, websiteURL: 'https://www.findadoc.jp' }
        expect(isAllowedApiOrigin('https://main.d3o8dt1mgc3ta1.amplifyapp.com', withoutAppId)).toBe(false)
        expect(isAllowedApiOrigin('https://main.d3o8dt1mgc3ta1.amplifyapp.com', { ...withoutAppId, amplifyAppId: '' }))
            .toBe(false)
        expect(isAllowedApiOrigin('https://www.findadoc.jp', withoutAppId)).toBe(true)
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
        const local = { isLocal: true, websiteURL: undefined }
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
