import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { siteRules } from '../lib/webStack.js'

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
    it('serves a slashed page URL from the slashless page file', () => {
        assert.deepEqual(firstMatch('/tokyo/'), { source: '/<*>/', target: '/<*>.html', status: '200' })
        assert.deepEqual(firstMatch('/ja-JP/tokyo/dentistry/'), {
            source: '/<*>/',
            target: '/<*>.html',
            status: '200'
        })
    })

    it('never redirects a slashed URL, because Amplify 301s the slashless path back to it', () => {
        for (const rule of rules) {
            const redirects = rule.status === '301' || rule.status === '302'
            assert.ok(!(redirects && rule.source.endsWith('/')), `${rule.source} -> ${rule.target} would loop`)
        }
    })

    it('leaves the homepage to its own file', () => {
        assert.notEqual(firstMatch('/')?.source, '/<*>/')
    })

    it('keeps client-only routes ahead of the slash rule', () => {
        assert.equal(firstMatch('/vi-VN/book/some-clinic/')?.target, '/200.html')
        assert.equal(firstMatch('/u/someone/')?.target, '/200.html')
    })

    it('ends with the not-found fallback', () => {
        assert.deepEqual(rules.at(-1), { source: '/<*>', target: '/<*>.html', status: '404-200' })
    })
})
