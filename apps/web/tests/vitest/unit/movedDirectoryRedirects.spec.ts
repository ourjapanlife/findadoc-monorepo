import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
    directoryPageKey,
    movedDirectoryPaths,
    nextPathHistory,
    normaliseDirectoryPath,
    parsePathHistory,
    PATH_HISTORY_FILE,
    publishedHistoryPaths,
    sitemapPaths,
    writeMovedRedirects
} from '~/utils/nuxt/movedDirectoryRedirects'
import { writeSlashRedirects } from '~/utils/nuxt/slashRedirects'

const CLINIC_ID = '5ca69f65-9c52-4f4e-8c02-9ae87824e1b2'
const DOCTOR_ID = '6e8b8fe4-bbad-4897-b0fa-e43f1d62660f'
const GONE_ID = '99c2f1e1-1b7f-475e-960a-887b4d2f0ae8'

const CLINIC_NOW = `/clinic/tochigi/nasushiobara/fukushima-orthopedic-hospital--${CLINIC_ID}`
const CLINIC_OLD = `/clinic/tochigi/nasushiobara/fukushima-orthopedic-clinic--${CLINIC_ID}`
const DOCTOR_NOW = `/doctor/hajime-suto--${DOCTOR_ID}`
const DOCTOR_OLD = `/doctor/sensei-sudo--${DOCTOR_ID}`

function pages(...paths: string[]): Map<string, string> {
    return new Map(paths.map(path => {
        const page = directoryPageKey(path)
        if (!page) {
            throw new Error(`${path} is not a directory page`)
        }
        return [`${page.localeCode} ${page.key}`, path]
    }))
}

describe('directoryPageKey', () => {
    it('names a clinic or doctor by its id, whatever the slug', () => {
        expect(directoryPageKey(CLINIC_OLD)?.key).toBe(directoryPageKey(CLINIC_NOW)?.key)
        expect(directoryPageKey(DOCTOR_OLD)?.key).toBe(`doctor ${DOCTOR_ID}`)
    })

    it('keeps the locale apart from the entity', () => {
        expect(directoryPageKey(`/ja-JP${CLINIC_NOW}`)).toEqual({ key: `clinic ${CLINIC_ID}`, localeCode: 'ja-JP' })
        expect(directoryPageKey(CLINIC_NOW)?.localeCode).toBe('en-US')
    })

    it('ignores hubs, facets and other pages', () => {
        expect(directoryPageKey('/tokyo/optometry')).toBeUndefined()
        expect(directoryPageKey('/about')).toBeUndefined()
        expect(directoryPageKey('/doctor/no-id')).toBeUndefined()
    })

    it('refuses a path that could leave the site folder', () => {
        expect(directoryPageKey(`/clinic/../../etc/x--${CLINIC_ID}`)).toBeUndefined()
        expect(directoryPageKey(`/doctor/a\\b--${DOCTOR_ID}`)).toBeUndefined()
    })
})

describe('normaliseDirectoryPath', () => {
    it('reads a full URL, percent-encoding, and a trailing slash', () => {
        expect(normaliseDirectoryPath(`https://www.findadoc.jp${CLINIC_OLD}/`)).toBe(CLINIC_OLD)
        expect(normaliseDirectoryPath(`/doctor/${encodeURIComponent('輝-山口')}--${DOCTOR_ID}`))
            .toBe(`/doctor/輝-山口--${DOCTOR_ID}`)
    })

    it('gives up on broken percent-encoding', () => {
        expect(normaliseDirectoryPath('/doctor/%E0%A4%A--x')).toBeUndefined()
    })
})

describe('movedDirectoryPaths', () => {
    const current = pages(CLINIC_NOW, `/ja-JP${CLINIC_NOW}`, DOCTOR_NOW)

    it('sends an old slug to the page the same id has now', () => {
        const moved = movedDirectoryPaths([CLINIC_OLD, DOCTOR_OLD], current)

        expect(moved.get(CLINIC_OLD)).toBe(CLINIC_NOW)
        expect(moved.get(DOCTOR_OLD)).toBe(DOCTOR_NOW)
    })

    it('keeps the locale, and falls back to English where the page is not published in it', () => {
        const moved = movedDirectoryPaths([`/ja-JP${CLINIC_OLD}`, `/ja-JP${DOCTOR_OLD}`], current)

        expect(moved.get(`/ja-JP${CLINIC_OLD}`)).toBe(`/ja-JP${CLINIC_NOW}`)
        expect(moved.get(`/ja-JP${DOCTOR_OLD}`)).toBe(DOCTOR_NOW)
    })

    it('leaves a removed listing and a current page alone', () => {
        const moved = movedDirectoryPaths([`/clinic/tokyo/minato/united-dental-office--${GONE_ID}`, CLINIC_NOW], current)

        expect(moved.size).toBe(0)
    })
})

describe('publishedHistoryPaths', () => {
    const history = (...paths: string[]) => JSON.stringify({ paths })

    it('reads the history the live site published', () => {
        expect(publishedHistoryPaths([history(CLINIC_OLD)], false)).toEqual([CLINIC_OLD])
    })

    it('keeps the paths of a newer kept history when a rollback brought back an older live one', () => {
        const paths = publishedHistoryPaths([history(CLINIC_OLD), history(CLINIC_OLD, DOCTOR_OLD)], false)

        expect(paths).toContain(DOCTOR_OLD)
    })

    it('uses the kept history alone when the live site has none', () => {
        expect(publishedHistoryPaths([undefined, history(DOCTOR_OLD)], false)).toEqual([DOCTOR_OLD])
    })

    it('starts empty on the first deploy, while the seed of lost paths exists', () => {
        expect(publishedHistoryPaths([undefined, undefined], true)).toEqual([])
    })

    it('refuses to start over once the history is required', () => {
        expect(() => publishedHistoryPaths([undefined, undefined], false)).toThrow(PATH_HISTORY_FILE)
    })
})

describe('nextPathHistory', () => {
    it('keeps old and current paths of published listings only', () => {
        const gone = `/clinic/tokyo/minato/united-dental-office--${GONE_ID}`
        const history = nextPathHistory([CLINIC_OLD, gone, '/tokyo/optometry'], pages(CLINIC_NOW))

        expect(history.paths).toEqual([CLINIC_NOW, CLINIC_OLD].sort())
    })
})

describe('sitemapPaths and parsePathHistory', () => {
    it('reads the locations of a sitemap', () => {
        const xml = `<urlset><url><loc>https://www.findadoc.jp${CLINIC_NOW}</loc></url><url><loc>https://www.findadoc.jp/</loc></url></urlset>`

        expect(sitemapPaths(xml)).toEqual([`https://www.findadoc.jp${CLINIC_NOW}`, 'https://www.findadoc.jp/'])
    })

    it('reads a history file and refuses anything else', () => {
        expect(parsePathHistory(JSON.stringify({ paths: [CLINIC_OLD, 3] }))).toEqual([CLINIC_OLD])
        expect(() => parsePathHistory('[]')).toThrow()
    })
})

describe('writeMovedRedirects', () => {
    let dir = ''

    beforeEach(async () => {
        dir = await mkdtemp(join(tmpdir(), 'moved-redirects-'))
    })

    afterEach(async () => {
        await rm(dir, { recursive: true, force: true })
    })

    async function page(path: string, html = '<html>page</html>') {
        const file = join(dir, `${path.slice(1)}.html`)
        await mkdir(join(file, '..'), { recursive: true })
        await writeFile(file, html)
    }

    it('writes the old URL and its slashed form as redirects to the current page', async () => {
        await page(CLINIC_NOW)

        expect(await writeMovedRedirects(dir, [CLINIC_OLD])).toBe(1)
        const html = await readFile(join(dir, `${CLINIC_OLD.slice(1)}.html`), 'utf8')
        expect(html).toContain(`url=${CLINIC_NOW}"`)
        expect(html).toContain(`<link rel="canonical" href="https://www.findadoc.jp${CLINIC_NOW}">`)
        expect(await readFile(join(dir, CLINIC_OLD.slice(1), 'index.html'), 'utf8')).toContain(`url=${CLINIC_NOW}"`)
    })

    it('publishes the history the next deploy reads', async () => {
        await page(CLINIC_NOW)
        await writeMovedRedirects(dir, [CLINIC_OLD])

        const history = parsePathHistory(await readFile(join(dir, PATH_HISTORY_FILE), 'utf8'))
        expect(history).toEqual([CLINIC_NOW, CLINIC_OLD].sort())
    })

    it('names the current file as the host spells it', async () => {
        // A decomposed Hangul slug: NFC would spell it differently from the file.
        const decomposed = `/doctor/${'민준'.normalize('NFD')}--${DOCTOR_ID}`
        await page(decomposed)

        await writeMovedRedirects(dir, [DOCTOR_OLD])
        const html = await readFile(join(dir, `${DOCTOR_OLD.slice(1)}.html`), 'utf8')
        expect(html).toContain(`url=${decomposed}"`)
    })

    it('never replaces a real page', async () => {
        await page(CLINIC_NOW)
        await page(CLINIC_OLD, '<html>real</html>')

        expect(await writeMovedRedirects(dir, [CLINIC_OLD])).toBe(0)
        expect(await readFile(join(dir, `${CLINIC_OLD.slice(1)}.html`), 'utf8')).toBe('<html>real</html>')
    })

    it('leaves the slashed-URL step a direct redirect to the current page', async () => {
        await page(CLINIC_NOW)
        await writeMovedRedirects(dir, [CLINIC_OLD])
        await writeSlashRedirects(dir)

        expect(await readFile(join(dir, CLINIC_OLD.slice(1), 'index.html'), 'utf8')).toContain(`url=${CLINIC_NOW}"`)
        expect(existsSync(join(dir, CLINIC_NOW.slice(1), 'index.html'))).toBe(true)
    })
})
