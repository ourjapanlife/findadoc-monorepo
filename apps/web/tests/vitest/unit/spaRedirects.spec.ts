/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { clientRenderedDirectoryLocaleCodes, DIRECTORY_PRERENDER_LOCALE_CODES } from '@findadoc/web-base/utils/localePath'
import {
    readRedirects,
    readServeJson,
    redirectRuleIndex
} from '../helpers/spaFallbackConfig'

describe('SPA fallbacks', () => {
    it('proxies the umami tracker and collect endpoint before the 404 catch-all', () => {
        const redirects = readRedirects()
        const script = redirectRuleIndex(redirects, /^\/stats\.js\s+https:\/\/cloud\.umami\.is\/script\.js\s+200/m)
        const collect = redirectRuleIndex(redirects, /^\/api\/send\s+https:\/\/gateway\.umami\.is\/api\/send\s+200/m)
        const notFound = redirectRuleIndex(redirects, /^\/\*\s+\/404\.html\s+404/m)

        expect(script, '/stats.js proxy').to.be.greaterThan(-1)
        expect(collect, '/api/send proxy').to.be.greaterThan(-1)
        expect(script).to.be.lessThan(notFound)
        expect(collect).to.be.lessThan(notFound)
    })

    it('rewrites profile deep links to the SPA shell before the 404 catch-all', () => {
        const redirects = readRedirects()
        const spa = redirectRuleIndex(redirects, /^\/u\/\*\s+\/200\.html\s+200/m)
        const notFound = redirectRuleIndex(redirects, /^\/\*\s+\/404\.html\s+404/m)

        expect(spa).to.be.greaterThan(-1)
        expect(notFound).to.be.greaterThan(-1)
        expect(spa).to.be.lessThan(notFound)
    })

    it('keeps the clinic hostname /book bounce on the SPA shell', () => {
        const redirects = readRedirects()
        expect(redirectRuleIndex(redirects, /^\/book\s+\/200\.html\s+200/m), '/book exact rewrite').to.be.greaterThan(-1)
        expect(redirects).to.not.match(/^\/book\/\*\s+\/200\.html/m)
    })

    it('sends old booking and manage links to the book app, keeping the locale and the rest of the path', () => {
        const redirects = readRedirects()
        const notFound = redirectRuleIndex(redirects, /^\/\*\s+\/404\.html\s+404/m)
        for (const rule of [
            /^\/book\/\*\s+https:\/\/book\.findadoc\.jp\/:splat\s+301/m,
            /^\/:locale\/book\/\*\s+https:\/\/book\.findadoc\.jp\/:locale\/:splat\s+301/m
        ]) {
            const index = redirectRuleIndex(redirects, rule)
            expect(index, String(rule)).to.be.greaterThan(-1)
            expect(index).to.be.lessThan(notFound)
        }

        const serve = readServeJson()
        expect(serve.redirects?.some(rule => rule.source === '/:locale/book/:path*'
          && rule.destination === 'https://book.findadoc.jp/:locale/:path*' && rule.type === 301)).to.equal(true)
        expect((serve.rewrites ?? []).some(rule => rule.source.startsWith('/book/'))).to.equal(false)
    })

    it('sends the old clinic dashboard to the clinics app, keeping the clinic id', () => {
        const redirects = readRedirects()
        const notFound = redirectRuleIndex(redirects, /^\/\*\s+\/404\.html\s+404/m)
        for (const rule of [
            /^\/clinic-dashboard\s+https:\/\/clinics\.findadoc\.jp\/\s+301/m,
            /^\/clinic-dashboard\/:id\s+https:\/\/clinics\.findadoc\.jp\/:id\s+301/m,
            /^\/:locale\/clinic-dashboard\/:id\s+https:\/\/clinics\.findadoc\.jp\/:id\s+301/m
        ]) {
            const index = redirectRuleIndex(redirects, rule)
            expect(index, String(rule)).to.be.greaterThan(-1)
            expect(index).to.be.lessThan(notFound)
        }
        expect(redirects).to.not.match(/clinic-dashboard\S*\s+\/200\.html/)

        const serve = readServeJson()
        expect(serve.redirects?.some(rule => rule.source === '/clinic-dashboard/:id'
          && rule.destination === 'https://clinics.findadoc.jp/:id' && rule.type === 301)).to.equal(true)
        expect((serve.rewrites ?? []).some(rule => rule.source.includes('clinic-dashboard'))).to.equal(false)
    })

    it('sends sign-in home, since the site signs nobody in', () => {
        expect(readRedirects()).to.match(/^\/login\s+\/\s+301/m)
        expect(readRedirects()).to.match(/^\/:locale\/login\s+\/:locale\s+301/m)
        expect((readServeJson().rewrites ?? []).some(rule => rule.source.includes('login'))).to.equal(false)
    })

    it('sends the removed My page to the 404 page, not the app shell', () => {
        expect(readRedirects()).to.not.match(/my-page/)
        const rewrites = readServeJson().rewrites ?? []
        expect(rewrites.some(rule => rule.source.includes('my-page'))).to.equal(false)
    })

    it('does not use a blanket 200 catch-all', () => {
        expect(readRedirects()).to.not.match(/^\/\*\s+\/(?:index|200)\.html\s+200/m)
    })

    it('mirrors profile SPA fallbacks in serve.json for the static preview server', () => {
        const serve = readServeJson()
        const rewrites = serve.rewrites ?? []
        expect(serve.cleanUrls).to.equal(true)
        expect(serve.trailingSlash).to.equal(false)
        expect(rewrites.some(rule => rule.source.startsWith('/u/') && rule.destination === '/200.html')).to.equal(true)
        expect(rewrites.some(rule => rule.source === '/**' || rule.source === '*')).to.equal(false)
    })

    /*
     * /search has no sub-routes. A `/search/*` wildcard turned stray paths such as the
     * analytics tag's `/search/%22%22` into 200 HTML, which the browser parsed as JavaScript.
     */
    it('does not give /search a wildcard', () => {
        expect(readRedirects()).to.not.match(/^\/search\/\*/m)
        const rewrites = readServeJson().rewrites ?? []
        expect(rewrites.some(rule => rule.source.startsWith('/search/'))).to.equal(false)
    })

    it('rewrites locale-prefixed SPA routes before the 404 catch-all', () => {
        const redirects = readRedirects()
        const spa = redirectRuleIndex(redirects, /^\/:locale\/book\s+\/200\.html\s+200/m)
        const notFound = redirectRuleIndex(redirects, /^\/\*\s+\/404\.html\s+404/m)
        expect(spa).to.be.greaterThan(-1)
        expect(spa).to.be.lessThan(notFound)

        const rewrites = readServeJson().rewrites ?? []
        expect(rewrites.some(rule => rule.source === '/book' && rule.destination === '/200.html')).to.equal(true)
        expect(rewrites.some(rule => rule.source === '/:locale/book' && rule.destination === '/200.html'))
            .to.equal(true)
    })

    /*
     * /search is prerendered in every locale, so its own HTML must answer. A 200
     * rewrite would serve the English SPA shell in its place.
     */
    it('gives /search no SPA rewrite in either file', () => {
        expect(readRedirects()).to.not.match(/^\/(?::locale\/)?search\s/m)
        const rewrites = readServeJson().rewrites ?? []
        expect(rewrites.some(rule => /^\/(?::locale\/)?search$/.test(rule.source))).to.equal(false)
    })

    /*
     * English and Japanese directory HTML is generated. Other locales would
     * 404 on refresh, so `_redirects` rewrites only the missing paths under those
     * prefixes. `serve` must not get the same splat: a matching rewrite
     * replaces /zh-CN/about.html instead of falling through to it.
     */
    it('rewrites non-generated locale directory URLs without shadowing Japanese files', () => {
        const redirects = readRedirects()
        const notFound = redirectRuleIndex(redirects, /^\/\*\s+\/404\.html\s+404/m)
        const serveSources = (readServeJson().rewrites ?? []).map(rule => rule.source)

        for (const code of clientRenderedDirectoryLocaleCodes()) {
            const rule = new RegExp(`^/${code}/\\*\\s+/200\\.html\\s+200`, 'm')
            const index = redirectRuleIndex(redirects, rule)
            expect(index, `${code} directory rewrite`).to.be.greaterThan(-1)
            expect(index).to.be.lessThan(notFound)
            expect(serveSources.some(source => source.startsWith(`/${code}`)), `${code} serve splat`).to.equal(false)
        }

        for (const code of DIRECTORY_PRERENDER_LOCALE_CODES) {
            expect(redirects).to.not.match(new RegExp(`^/${code}/\\*\\s+/200\\.html\\s+200`, 'm'))
        }
    })

    /*
     * Unprefixed clinic, doctor, and geography URLs are prerendered. An SPA
     * rewrite would turn unknown IDs or locations into 200 HTML. Missing files
     * must hit the 404 catch-all. Japanese uses the same rule (no /ja-JP/* splat).
     */
    it('does not give /clinic or /doctor an SPA rewrite', () => {
        // The /clinic segment only. /clinic-dashboard is a redirect to the clinics app.
        expect(readRedirects()).to.not.match(/^\/clinic(?:\/|\s)/m)
        expect(readRedirects()).to.not.match(/^\/doctor/m)
        const rewrites = readServeJson().rewrites ?? []
        expect(rewrites.some(rule => rule.source === '/clinic' || rule.source.startsWith('/clinic/'))).to.equal(false)
        expect(rewrites.some(rule => rule.source.startsWith('/doctor'))).to.equal(false)
    })

    it('sends unknown geography paths to the 404 catch-all', () => {
        const redirects = readRedirects()
        const spaSources = [...redirects.matchAll(/^(\S+)\s+\/200\.html\s+200/gm)]
            .map(match => match[1])
            .filter((source): source is string => Boolean(source))
        const notFound = redirectRuleIndex(redirects, /^\/\*\s+\/404\.html\s+404/m)

        expect(notFound).to.be.greaterThan(-1)

        for (const path of ['/not-a-real-prefecture-xyz', '/tokyo/not-a-real-city-xyz']) {
            const hasSpaRewrite = spaSources.some(source => {
                if (source.endsWith('/*')) {
                    const prefix = source.slice(0, -2)
                    return path === prefix || path.startsWith(`${prefix}/`)
                }
                return path === source
            })
            expect(hasSpaRewrite, path).to.equal(false)
        }
    })
})
