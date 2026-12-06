import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
    markSpaFallback,
    markSpaFallbackHtml,
    slashRedirectHtml,
    writeSlashRedirects
} from '~/utils/nuxt/slashRedirects'

describe('slashRedirectHtml', () => {
    it('sends the slashed URL to the slashless page at once', () => {
        const html = slashRedirectHtml('/tokyo/dentistry')

        expect(html).toContain('<meta http-equiv="refresh" content="0; url=/tokyo/dentistry">')
        expect(html).toContain('<link rel="canonical" href="https://www.findadoc.jp/tokyo/dentistry">')
    })

    it('names the page language and has a title', () => {
        expect(slashRedirectHtml('/tokyo')).toContain('<html lang="en-US">')
        expect(slashRedirectHtml('/ja-JP/tokyo')).toContain('<html lang="ja-JP">')
        expect(slashRedirectHtml('/tokyo')).toContain('<title>Find a Doc, Japan</title>')
    })

    it('escapes the path in attributes', () => {
        expect(slashRedirectHtml('/a"b<c')).toContain('url=/a&quot;b&lt;c"')
    })
})

describe('writeSlashRedirects', () => {
    let dir = ''

    beforeEach(async () => {
        dir = await mkdtemp(join(tmpdir(), 'slash-redirects-'))
    })

    afterEach(async () => {
        await rm(dir, { recursive: true, force: true })
    })

    async function page(path: string, html = '<html>page</html>') {
        await mkdir(join(dir, path, '..'), { recursive: true })
        await writeFile(join(dir, path), html)
    }

    it('writes a redirect for every page, nested and localized', async () => {
        await page('about.html')
        await page('tokyo.html')
        await page('tokyo/dentistry.html')
        await page('ja-JP.html')

        expect(await writeSlashRedirects(dir)).toBe(4)
        expect(await readFile(join(dir, 'about/index.html'), 'utf8')).toContain('url=/about"')
        expect(await readFile(join(dir, 'tokyo/index.html'), 'utf8')).toContain('url=/tokyo"')
        expect(await readFile(join(dir, 'tokyo/dentistry/index.html'), 'utf8')).toContain('url=/tokyo/dentistry"')
        expect(await readFile(join(dir, 'ja-JP/index.html'), 'utf8')).toContain('url=/ja-JP"')
    })

    it('leaves the homepage, the app shell, the 404 page and build assets alone', async () => {
        await page('index.html')
        await page('200.html')
        await page('404.html')
        await page('_nuxt/chunk.html')

        expect(await writeSlashRedirects(dir)).toBe(0)
        expect(existsSync(join(dir, '200/index.html'))).toBe(false)
        expect(existsSync(join(dir, '404/index.html'))).toBe(false)
    })

    it('writes nothing when there is no output folder', async () => {
        expect(await writeSlashRedirects(join(dir, 'missing'))).toBe(0)
    })

    it('never replaces a real index page', async () => {
        await page('guides.html')
        await page('guides/index.html', '<html>real</html>')

        expect(await writeSlashRedirects(dir)).toBe(0)
        expect(await readFile(join(dir, 'guides/index.html'), 'utf8')).toBe('<html>real</html>')
    })
})

describe('markSpaFallbackHtml', () => {
    it('marks the app shell noindex and English before JavaScript runs', () => {
        const html = markSpaFallbackHtml('<!DOCTYPE html><html><head><title>Home</title></head><body></body></html>')

        expect(html).toContain('<html lang="en-US"><head><meta name="robots" content="noindex">')
    })

    it('keeps a lang and a robots tag that are already there', () => {
        const html = '<html lang="ja-JP"><head><meta name="robots" content="noindex"></head></html>'

        expect(markSpaFallbackHtml(html)).toBe(html)
    })
})

describe('markSpaFallback', () => {
    it('rewrites 200.html in the site folder and reports a missing one', async () => {
        const dir = await mkdtemp(join(tmpdir(), 'spa-fallback-'))
        try {
            expect(await markSpaFallback(dir)).toBe(false)
            await writeFile(join(dir, '200.html'), '<html><head></head></html>')

            expect(await markSpaFallback(dir)).toBe(true)
            expect(await readFile(join(dir, '200.html'), 'utf8')).toContain('content="noindex"')
        } finally {
            await rm(dir, { recursive: true, force: true })
        }
    })
})
