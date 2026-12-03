import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { HUB_LOCALES, PREFIXED_LOCALES, webRoutingFunctionCode } from '../lib/webRouting.js'

interface FunctionRequest {
    uri: string
    headers: Record<string, { value: string }>
    querystring: Record<string, { value: string, multiValue?: { value: string }[] }>
}

interface FunctionResponse {
    statusCode: number
    headers?: Record<string, { value: string }>
}

type Handler = (event: { request: FunctionRequest }) => FunctionRequest | FunctionResponse

// The same source CloudFront runs, evaluated here.
function loadHandler(code: string): Handler {
    return new Function(`${code}\nreturn handler`)() as Handler
}

function run(handler: Handler, uri: string, options: {
    host?: string
    query?: FunctionRequest['querystring']
} = {}): FunctionRequest | FunctionResponse {
    return handler({
        request: {
            uri,
            headers: { host: { value: options.host ?? 'www.findadoc.jp' } },
            querystring: options.query ?? {},
        },
    })
}

function servedUri(handler: Handler, uri: string, host?: string): string {
    const result = run(handler, uri, { host })
    if (!('uri' in result)) {
        throw new Error(`${uri} was answered with ${result.statusCode}`)
    }
    return result.uri
}

const site = loadHandler(webRoutingFunctionCode())
const preview = loadHandler(webRoutingFunctionCode({ previewLabel: /^pr-\d+-web$/ }))

describe('web routing', () => {
    it('serves the homepage and generated pages as html files', () => {
        expect(servedUri(site, '/')).toBe('/index.html')
        expect(servedUri(site, '/about')).toBe('/about.html')
        expect(servedUri(site, '/ja-JP')).toBe('/ja-JP.html')
        expect(servedUri(site, '/ja-JP/insurance')).toBe('/ja-JP/insurance.html')
        expect(servedUri(site, '/clinic/tokyo/minato/example-clinic')).toBe('/clinic/tokyo/minato/example-clinic.html')
        expect(servedUri(site, '/ja-JP/doctor/example-doctor')).toBe('/ja-JP/doctor/example-doctor.html')
        expect(servedUri(site, '/tokyo/dentistry')).toBe('/tokyo/dentistry.html')
    })

    it('serves files as they are', () => {
        expect(servedUri(site, '/_nuxt/entry.abc123.js')).toBe('/_nuxt/entry.abc123.js')
        expect(servedUri(site, '/sitemap.xml')).toBe('/sitemap.xml')
        expect(servedUri(site, '/insurance.md')).toBe('/insurance.md')
        expect(servedUri(site, '/_directory/search.json')).toBe('/_directory/search.json')
    })

    it('serves the app shell for client-only pages in every locale', () => {
        for (const prefix of ['', '/ja-JP', '/fr-FR']) {
            expect(servedUri(site, `${prefix}/search`)).toBe('/200.html')
            expect(servedUri(site, `${prefix}/book/123`)).toBe('/200.html')
            expect(servedUri(site, `${prefix}/clinic-dashboard/abc/settings`)).toBe('/200.html')
            expect(servedUri(site, `${prefix}/u/some.user`)).toBe('/200.html')
        }
    })

    it('keeps an unknown page a real 404 instead of the app shell', () => {
        expect(servedUri(site, '/nope')).toBe('/nope.html')
        expect(servedUri(site, '/dashboard/extra')).toBe('/dashboard/extra.html')
        // Japanese has clinic HTML, so an unknown Japanese clinic stays a 404 (no /ja-JP/* rewrite).
        expect(servedUri(site, '/ja-JP/clinic/tokyo/minato/unknown')).toBe('/ja-JP/clinic/tokyo/minato/unknown.html')
    })

    it('renders directory pages in the browser for locales that do not generate them', () => {
        expect(servedUri(site, '/zh-CN/clinic/tokyo/minato/example-clinic')).toBe('/200.html')
        expect(servedUri(site, '/fr-FR/tokyo')).toBe('/200.html')
        expect(servedUri(site, '/fr-FR/doctor/example-doctor')).toBe('/200.html')
        // Hub locales have hub and facet HTML, and every locale has the marketing pages.
        expect(servedUri(site, '/zh-CN/tokyo/dentistry')).toBe('/zh-CN/tokyo/dentistry.html')
        expect(servedUri(site, '/fr-FR/about')).toBe('/fr-FR/about.html')
        expect(servedUri(site, '/fr-FR')).toBe('/fr-FR.html')
    })

    it('redirects a trailing slash to the slashless url and keeps the query', () => {
        const result = run(site, '/about/', { query: { a: { value: '1' }, b: { value: '' } } })
        expect(result).toMatchObject({ statusCode: 301, headers: { location: { value: '/about?a=1&b' } } })
    })

    it('never redirects to another host', () => {
        const result = run(site, '//evil.example/')
        expect(result).toMatchObject({ statusCode: 301, headers: { location: { value: '/evil.example' } } })
    })

    it('agrees with every app-shell rewrite in _redirects', () => {
        const redirectsPath = join(dirname(fileURLToPath(import.meta.url)), '../../apps/web/public/_redirects')
        const rules = readFileSync(redirectsPath, 'utf8')
            .split(/\r?\n/)
            .map(line => line.trim().split(/\s+/))
            .filter(parts => parts[1] === '/200.html' && parts[2] === '200')
            .map(parts => parts[0])

        expect(rules.length).toBeGreaterThan(20)
        for (const rule of rules) {
            const locales = rule.startsWith('/:locale/') ? PREFIXED_LOCALES : ['']
            // _redirects sends every missing hub-locale path to the shell; Amplify serves the hub
            // file first. Here a hub-locale path is its hub file, so check a clinic page there.
            const isHubSplat = (HUB_LOCALES as readonly string[]).some(locale => rule === `/${locale}/*`)
            for (const locale of locales) {
                const path = rule
                    .replace('/:locale', `/${locale}`)
                    .replace(/\/\*$/, isHubSplat ? '/clinic/tokyo/minato/example' : '/example-page')
                expect(servedUri(site, path), `${rule} as ${path}`).toBe('/200.html')
            }
        }
    })
})

describe('web preview routing', () => {
    it('serves each pull request from its own prefix', () => {
        expect(servedUri(preview, '/', 'pr-12-web.preview.findadoc.jp')).toBe('/pr-12-web/index.html')
        expect(servedUri(preview, '/search', 'pr-12-web.preview.findadoc.jp')).toBe('/pr-12-web/200.html')
        expect(servedUri(preview, '/_nuxt/a.js', 'pr-7-web.preview.findadoc.jp')).toBe('/pr-7-web/_nuxt/a.js')
    })

    it('refuses a hostname that is not a preview label', () => {
        for (const host of ['www.preview.findadoc.jp', 'pr-12-book.preview.findadoc.jp', 'pr-x-web.preview.findadoc.jp']) {
            expect(run(preview, '/', { host })).toMatchObject({ statusCode: 404 })
        }
    })
})
