import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
    BOOK_APP_ORIGIN,
    CLINICS_APP_ORIGIN,
    MARKDOWN_NOINDEX,
    MISSING_MARKDOWN_SOURCE,
    PREFIXED_LOCALES,
    SECURITY_HEADERS,
    siteHeaders,
    siteRules
} from '../lib/webStack.js'

const rules = siteRules()

// Amplify's `<*>` as a regular expression. `.*` also matches an empty segment, which keeps the check strict.
// A `</regex/>` source is that regular expression.
function sourcePattern(source: string): RegExp {
    const regex = /^<\/(.*)\/>$/.exec(source)
    if (regex) {
        return new RegExp(regex[1])
    }
    const escaped = source.split('<*>').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    return new RegExp(`^${escaped.join('.*')}$`)
}

// A domain source matches every path on that host only. Other sources match the path on any host.
function firstMatch(path: string, host = 'www.findadoc.jp') {
    return rules.find(rule => {
        const domain = /^https:\/\/([^/]+)$/.exec(rule.source)
        return domain ? domain[1] === host : sourcePattern(rule.source).test(path)
    })
}

describe('siteRules', () => {
    it('redirects the apex to www first, with no path in the source, which Amplify would ignore', () => {
        assert.deepEqual(rules[0], { source: 'https://findadoc.jp', target: 'https://www.findadoc.jp', status: '301' })
        assert.equal(firstMatch('/tokyo', 'findadoc.jp'), rules[0])
        assert.equal(firstMatch('/stats.js', 'findadoc.jp'), rules[0])
    })

    it('leaves www and clinic hostnames off the apex redirect', () => {
        assert.notEqual(firstMatch('/', 'www.findadoc.jp')?.status, '301')
        assert.notEqual(firstMatch('/', 'sample-clinic.findadoc.jp')?.status, '301')
        assert.equal(siteRules('example.org')[0]?.source, 'https://example.org')
    })

    it('serves the markdown 404 for a missing .md URL, and the HTML 404 for anything else', () => {
        for (const path of [
            '/missing.md', '/ja-JP/about.md', '/guides/nope.md', '/u/someone/notes.md'
        ]) {
            assert.deepEqual(firstMatch(path), { source: MISSING_MARKDOWN_SOURCE, target: '/404.md', status: '404-200' })
        }
        for (const path of ['/missing', '/missing.mdx', '/md', '/notes.md/page']) {
            assert.equal(firstMatch(path)?.target, '/404.html', path)
        }
        assert.ok(readFileSync(new URL('../../apps/web/public/404.md', import.meta.url), 'utf8').length > 0)
    })

    it('serves the app shell under a client tree but never for a .md path there', () => {
        for (const locale of ['', '/ja-JP', '/de-DE']) {
            for (const tree of ['/u']) {
                assert.equal(firstMatch(`${locale}${tree}/x`)?.target, '/200.html', `${locale}${tree}/x`)
                assert.equal(firstMatch(`${locale}${tree}/a/b`)?.target, '/200.html', `${locale}${tree}/a/b`)
                // Amplify applies a 200 rewrite before a 404 rule, so the rewrite itself must not match.
                const shellRules = rules.filter(rule => rule.status === '200' && rule.target === '/200.html')
                const md = `${locale}${tree}/x.md`
                assert.ok(!shellRules.some(rule => sourcePattern(rule.source).test(md)), md)
            }
        }
        assert.notEqual(firstMatch('/urology')?.target, '/200.html')
        assert.notEqual(firstMatch('/bookstore/x')?.target, '/200.html')
    })

    it('escapes every slash inside a regular expression source', () => {
        for (const rule of rules.filter(entry => entry.source.startsWith('</'))) {
            const body = rule.source.slice(2, -2)
            assert.ok(!/(^|[^\\])\//.test(body), `${rule.source} has an unescaped slash`)
        }
    })

    it('puts a wildcard only at the end of a source, the one place Amplify honours it', () => {
        for (const rule of rules) {
            const wildcards = rule.source.split('<*>').length - 1
            assert.ok(wildcards <= 1, `${rule.source} has more than one <*>`)
            assert.ok(wildcards === 0 || rule.source.endsWith('<*>'), `${rule.source} has text after <*>`)
        }
    })

    it('never redirects a slashed URL, because Amplify 301s the slashless path back to it', () => {
        for (const rule of rules) {
            const redirects = rule.status === '301' || rule.status === '302'
            assert.ok(!(redirects && rule.source.endsWith('/')), `${rule.source} -> ${rule.target} would loop`)
        }
    })

    it('keeps client-only routes ahead of the not-found fallback', () => {
        assert.equal(firstMatch('/vi-VN/book')?.target, '/200.html')
        assert.equal(firstMatch('/u/someone')?.target, '/200.html')
    })

    it('lists every site locale but the default', () => {
        const i18n = readFileSync(new URL('../../packages/web-base/i18n/localeList.ts', import.meta.url), 'utf8')
        const siteLocales = [...i18n.matchAll(/^\s+\w+: '([a-z]{2}-[A-Z]{2})',?$/gm)].map(match => match[1])
        assert.ok(siteLocales.length > 1, 'no locales read from packages/web-base/i18n/localeList.ts')
        assert.deepEqual([...PREFIXED_LOCALES].sort(), siteLocales.filter(code => code !== 'en-US').sort())
    })

    it('serves the app shell for client-only pages in every locale', () => {
        for (const locale of ['', ...PREFIXED_LOCALES.map(code => `/${code}`)]) {
            for (const path of ['/dashboard', '/book', '/u/someone']) {
                assert.equal(firstMatch(`${locale}${path}`)?.target, '/200.html', `${locale}${path}`)
            }
        }
    })

    it('sends the old clinic dashboard to the same clinic in the clinics app, in every locale', () => {
        for (const locale of ['', ...PREFIXED_LOCALES.map(code => `/${code}`)]) {
            assert.deepEqual(firstMatch(`${locale}/clinic-dashboard`), {
                source: `${locale}/clinic-dashboard`, target: `${CLINICS_APP_ORIGIN}/`, status: '301'
            })
            assert.deepEqual(firstMatch(`${locale}/clinic-dashboard/some-clinic`), {
                source: `${locale}/clinic-dashboard/<*>`, target: `${CLINICS_APP_ORIGIN}/<*>`, status: '301'
            })
        }
    })

    it('sends an old Book page and manage link to the book app, keeping the locale and the path', () => {
        for (const locale of ['', ...PREFIXED_LOCALES.map(code => `/${code}`)]) {
            for (const path of ['/book/some-clinic', '/book/manage']) {
                assert.deepEqual(firstMatch(`${locale}${path}`), {
                    source: `${locale}/book/<*>`, target: `${BOOK_APP_ORIGIN}${locale}/<*>`, status: '301'
                }, `${locale}${path}`)
            }
        }
        // A clinic hostname's `/book` stays: it bounces to that clinic's Book page.
        assert.equal(firstMatch('/book', 'sample-clinic.findadoc.jp')?.target, '/200.html')
        // Amplify applies a redirect before a 404-200 rule whatever their order, so a .md path moves too.
        const bookRule = rules.find(rule => rule.source === '/ja-JP/book/<*>')
        assert.ok(bookRule && sourcePattern(bookRule.source).test('/ja-JP/book/missing.md'))
    })

    it('sends sign-in to the home page, since the site signs nobody in', () => {
        assert.equal(firstMatch('/login')?.target, '/')
        assert.equal(firstMatch('/login/callback')?.target, '/')
        assert.equal(firstMatch('/ja-JP/login')?.target, '/ja-JP')
        assert.equal(firstMatch('/ja-JP/login')?.status, '301')
    })

    it('answers the removed My page with the 404 page, not the app shell', () => {
        for (const path of ['/my-page', '/my-page/edit-facility/x', '/ja-JP/my-page']) {
            assert.equal(firstMatch(path)?.target, '/404.html', path)
        }
    })

    it('serves the generated search page in every locale instead of the app shell', () => {
        for (const locale of ['', ...PREFIXED_LOCALES.map(code => `/${code}`)]) {
            assert.equal(firstMatch(`${locale}/search`)?.status, '404-200', `${locale}/search`)
        }
    })

    it('ends with the 404 page, served with status 404 at the requested URL', () => {
        assert.deepEqual(rules.at(-1), { source: '/<*>', target: '/404.html', status: '404-200' })
    })

    it('never rewrites a miss to a page file, which Amplify answers with an empty 404', () => {
        for (const rule of rules) {
            assert.ok(!rule.target.includes('<*>.html'), `${rule.source} -> ${rule.target}`)
        }
    })
})

describe('siteHeaders', () => {
    it('sends the security headers on every path, after the specific patterns', () => {
        const headers = siteHeaders()
        const sitewide = headers.indexOf("- pattern: '**'\n")
        assert.ok(sitewide > headers.indexOf("- pattern: '**/*.md'"), 'security headers come last')
        for (const { key } of SECURITY_HEADERS) {
            assert.ok(headers.indexOf(`- key: '${key}'`) > sitewide, key)
        }
        assert.match(headers, /value: 'frame-ancestors ''self'''/)
    })

    it('caches hashed scripts and styles for a year, but not the build manifest', () => {
        const headers = siteHeaders()
        for (const pattern of ['/_nuxt/*.js', '/_nuxt/*.css']) {
            assert.ok(headers.includes(`- pattern: '${pattern}'\n    headers:\n      - key: 'Cache-Control'\n        value: 'public, max-age=31536000, immutable'`), pattern)
        }
        assert.ok(!headers.includes("'/_nuxt/*'\n"), 'a pattern that could match /_nuxt/builds/latest.json')
    })

    it('never sets the same header in two patterns', () => {
        const keys = [...siteHeaders().matchAll(/- key: '([^']+)'/g)].map(match => match[1])
        const counts = new Map<string, number>()
        for (const key of keys) {
            counts.set(key, (counts.get(key) ?? 0) + 1)
        }
        assert.ok((counts.get('Strict-Transport-Security') ?? 0) === 1)
        assert.ok((counts.get('Cache-Control') ?? 0) === 2, 'one per asset type, never on the same file')
    })

    it('serves markdown twins, llms.txt and robots.txt as UTF-8', () => {
        const headers = siteHeaders()
        assert.match(headers, /- pattern: '\*\*\/\*\.md'\n {4}headers:\n {6}- key: 'Content-Type'\n {8}value: 'text\/markdown; charset=utf-8'/)
        assert.match(headers, /- pattern: '\/llms\.txt'\n {4}headers:\n {6}- key: 'Content-Type'\n {8}value: 'text\/plain; charset=utf-8'/)
        assert.match(headers, /- pattern: '\/robots\.txt'/)
    })

    it('keeps markdown twins out of search results, and only them', () => {
        const headers = siteHeaders()
        const start = headers.indexOf("- pattern: '**/*.md'")
        const markdownRule = headers.slice(start, headers.indexOf('- pattern:', start + 1))
        const noindex = `- key: '${MARKDOWN_NOINDEX.key}'\n        value: '${MARKDOWN_NOINDEX.value}'`
        assert.ok(start >= 0, 'a rule for **/*.md')
        assert.ok(markdownRule.includes(noindex), markdownRule)
        assert.equal([...headers.matchAll(/- key: 'X-Robots-Tag'/g)].length, 1, 'no page gets noindex')
    })
})
