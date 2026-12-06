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

    it('ends with the not-found fallback', () => {
        assert.deepEqual(rules.at(-1), { source: '/<*>', target: '/<*>.html', status: '404-200' })
    })
})
