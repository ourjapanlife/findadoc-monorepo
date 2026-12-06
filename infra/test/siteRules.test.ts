import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { PREFIXED_LOCALES, siteHeaders, siteRules } from '../lib/webStack.js'

const rules = siteRules()

// Amplify's `<*>` as a regular expression. `.*` also matches an empty segment, which keeps the check strict.
function sourcePattern(source: string): RegExp {
    const escaped = source.split('<*>').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    return new RegExp(`^${escaped.join('.*')}$`)
}

function firstMatch(path: string) {
    return rules.find(rule => sourcePattern(rule.source).test(path))
}

describe('siteRules', () => {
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
        assert.equal(firstMatch('/vi-VN/book/some-clinic')?.target, '/200.html')
        assert.equal(firstMatch('/u/someone')?.target, '/200.html')
    })

    it('lists every site locale but the default', () => {
        const i18n = readFileSync(new URL('../../apps/web/i18n/index.ts', import.meta.url), 'utf8')
        const siteLocales = [...i18n.matchAll(/^\s+\w+: '([a-z]{2}-[A-Z]{2})',?$/gm)].map(match => match[1])
        assert.ok(siteLocales.length > 1, 'no locales read from apps/web/i18n/index.ts')
        assert.deepEqual([...PREFIXED_LOCALES].sort(), siteLocales.filter(code => code !== 'en-US').sort())
    })

    it('serves the app shell for client-only pages in every locale', () => {
        for (const locale of ['', ...PREFIXED_LOCALES.map(code => `/${code}`)]) {
            for (const path of ['/login', '/my-page/bookings', '/book/some-clinic', '/u/someone']) {
                assert.equal(firstMatch(`${locale}${path}`)?.target, '/200.html', `${locale}${path}`)
            }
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
    it('serves markdown twins, llms.txt and robots.txt as UTF-8', () => {
        const headers = siteHeaders()
        assert.match(headers, /- pattern: '\*\*\/\*\.md'\n {4}headers:\n {6}- key: 'Content-Type'\n {8}value: 'text\/markdown; charset=utf-8'/)
        assert.match(headers, /- pattern: '\/llms\.txt'\n {4}headers:\n {6}- key: 'Content-Type'\n {8}value: 'text\/plain; charset=utf-8'/)
        assert.match(headers, /- pattern: '\/robots\.txt'/)
    })
})
