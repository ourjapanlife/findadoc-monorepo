/// <reference types="vitest/globals" />
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'chai'

const webRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const SOURCE_DIRS = ['components', 'layouts', 'pages']

function vueFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) {
            return vueFiles(path)
        }
        return entry.name.endsWith('.vue') ? [path] : []
    })
}

describe('links that open a new tab', () => {
    it('carry rel="noopener noreferrer"', () => {
        const missing = SOURCE_DIRS.flatMap(dir => vueFiles(join(webRoot, dir))).flatMap(file => {
            const source = readFileSync(file, 'utf8')
            const tags = source.match(/<[A-Za-z][\w-]*\b[^>]*?target="_blank"[^>]*>/gs) ?? []
            return tags
                .filter(tag => !/\brel="[^"]*\bnoopener\b[^"]*\bnoreferrer\b[^"]*"/.test(tag))
                .map(tag => `${relative(webRoot, file)}: ${tag.replace(/\s+/g, ' ').slice(0, 80)}`)
        })

        expect(missing).to.deep.equal([])
    })
})

describe('internal links', () => {
    it('go through useLocaleLink, so a translated page links pages in its own language', () => {
        // Moderation is English-only and private, so its links stay fixed. The 404 page is one shared,
        // noindex file for every locale: a link chosen from the URL would not match its prerendered HTML.
        const fixed = SOURCE_DIRS.flatMap(dir => vueFiles(join(webRoot, dir)))
            .filter(file => !file.includes('moderation-panel'))
            .flatMap(file => [...readFileSync(file, 'utf8').matchAll(/\sto="(\/[^"]*)"/g)]
                .map(match => `${relative(webRoot, file)}: ${match[1]}`))
            .filter(entry => !entry.startsWith('layouts/errorLayout.vue'))

        expect(fixed).to.deep.equal([])
    })
})
