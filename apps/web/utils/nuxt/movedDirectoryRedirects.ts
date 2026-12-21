import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { DEFAULT_LOCALE_CODE, localeCodeFromPath, unlocalizedPath } from '@findadoc/web-base/utils/localePath'
import { FACILITY_ID_SEPARATOR } from '@findadoc/web-base/utils/clinicPath'
import { htmlFiles, slashRedirectHtml } from './slashRedirects'

/** The file each production deploy publishes and the next one reads: every clinic and doctor path seen. */
export const PATH_HISTORY_FILE = 'directory-paths.json'

export interface PathHistory {
    paths: string[]
}

/** A slug segment as `slugifySegment` writes it, so a path from outside cannot leave the site folder. */
const SEGMENT = '[\\p{Letter}\\p{Number}]+(?:-+[\\p{Letter}\\p{Number}]+)*'
const CLINIC_PATH = new RegExp(`^/clinic/${SEGMENT}/${SEGMENT}/${SEGMENT}$`, 'u')
const DOCTOR_PATH = new RegExp(`^/doctor/${SEGMENT}$`, 'u')

/** Decodes a path or URL, drops a trailing slash, and NFC-normalises it. Undefined when it cannot be read. */
export function normaliseDirectoryPath(pathOrUrl: string): string | undefined {
    let path = pathOrUrl.trim()
    if (/^https?:\/\//u.test(path)) {
        try {
            path = new URL(path).pathname
        } catch {
            return undefined
        }
    }
    try {
        path = decodeURI(path)
    } catch {
        return undefined
    }
    if (path.length > 1 && path.endsWith('/')) {
        path = path.slice(0, -1)
    }
    return path.normalize('NFC')
}

/**
 * The entity a clinic or doctor path names, as `{kind} {id}`, and its locale. The id is what stays when a
 * name or city changes, so two paths with one key are the same page. Undefined for any other path.
 */
export function directoryPageKey(path: string): { key: string, localeCode: string } | undefined {
    const bare = unlocalizedPath(path)
    const kind = CLINIC_PATH.test(bare) ? 'clinic' : DOCTOR_PATH.test(bare) ? 'doctor' : undefined
    const separator = bare.lastIndexOf(FACILITY_ID_SEPARATOR)
    if (kind === undefined || separator < 0) {
        return undefined
    }
    const id = bare.slice(separator + FACILITY_ID_SEPARATOR.length)
    if (id === '') {
        return undefined
    }
    return { key: `${kind} ${id}`, localeCode: localeCodeFromPath(path) }
}

function localeKey(localeCode: string, key: string): string {
    return `${localeCode} ${key}`
}

/**
 * The clinic and doctor pages a generated site has, by locale and entity. Each path keeps the spelling of
 * its file, so a redirect names the file the host has; compare paths with `.normalize('NFC')`.
 */
export async function currentDirectoryPages(publicDir: string): Promise<Map<string, string>> {
    const pages = new Map<string, string>()
    for (const file of await htmlFiles(publicDir)) {
        const name = relative(publicDir, file).split(sep).join('/')
        if (name.endsWith('/index.html')) {
            continue
        }
        const path = `/${name.slice(0, -'.html'.length)}`
        const page = directoryPageKey(path.normalize('NFC'))
        if (page) {
            pages.set(localeKey(page.localeCode, page.key), path)
        }
    }
    return pages
}

/**
 * Old paths whose clinic or doctor is still published at another path, each with that path. A page in a
 * locale it is no longer published in goes to the English page. A path whose entity is gone is left out,
 * so it stays a 404.
 */
export function movedDirectoryPaths(oldPaths: Iterable<string>, current: Map<string, string>): Map<string, string> {
    const published = new Set([...current.values()].map(path => path.normalize('NFC')))
    const moved = new Map<string, string>()
    for (const raw of oldPaths) {
        const path = normaliseDirectoryPath(raw)
        const page = path === undefined ? undefined : directoryPageKey(path)
        if (path === undefined || page === undefined || published.has(path)) {
            continue
        }
        const target = current.get(localeKey(page.localeCode, page.key))
          ?? current.get(localeKey(DEFAULT_LOCALE_CODE, page.key))
        if (target !== undefined) {
            moved.set(path, target)
        }
    }
    return moved
}

/**
 * The history the next deploy reads: every known path of a clinic or doctor that is published now.
 * Paths of entities that are gone are dropped, so the file never names a hidden or archived listing.
 */
export function nextPathHistory(oldPaths: Iterable<string>, current: Map<string, string>): PathHistory {
    const paths = new Set([...current.values()].map(path => path.normalize('NFC')))
    const keys = new Set([...paths].flatMap(path => directoryPageKey(path)?.key ?? []))
    for (const raw of oldPaths) {
        const path = normaliseDirectoryPath(raw)
        const page = path === undefined ? undefined : directoryPageKey(path)
        if (path !== undefined && page !== undefined && keys.has(page.key)) {
            paths.add(path)
        }
    }
    return { paths: [...paths].sort() }
}

async function writeIfMissing(file: string, html: string): Promise<boolean> {
    if (existsSync(file)) {
        return false
    }
    await mkdir(join(file, '..'), { recursive: true })
    await writeFile(file, html)
    return true
}

/**
 * Writes a redirect at each old clinic or doctor path (`old.html` and `old/index.html`) to the page that
 * entity has now, and writes the next path history. A name or city fix changes the slug but not the id,
 * so without this the old URL, and what search engines learned about it, would end in a 404.
 * A real file is never replaced. Returns how many old paths now redirect.
 */
export async function writeMovedRedirects(publicDir: string, oldPaths: Iterable<string>): Promise<number> {
    const known = [...oldPaths]
    const current = await currentDirectoryPages(publicDir)
    const moved = movedDirectoryPaths(known, current)
    let written = 0
    for (const [path, target] of moved) {
        const parts = path.slice(1).split('/')
        const pageFile = `${join(publicDir, ...parts)}.html`
        // A real page at the old path stays, and so does the slashed redirect to it.
        if (existsSync(pageFile)) {
            continue
        }
        const html = slashRedirectHtml(target)
        await writeIfMissing(pageFile, html)
        await writeIfMissing(join(publicDir, ...parts, 'index.html'), html)
        written += 1
    }
    const history = nextPathHistory(known, current)
    await writeFile(join(publicDir, PATH_HISTORY_FILE), `${JSON.stringify(history)}\n`)
    return written
}

/** The paths in a sitemap's `<loc>` entries. */
export function sitemapPaths(xml: string): string[] {
    return [...xml.matchAll(/<loc>([^<]+)<\/loc>/gu)].flatMap(match => match[1] ?? [])
}

/**
 * Every path of the histories found: the one the live site serves, and the one the last deploy kept as a
 * workflow artifact. A rollback of the site brings back an older live history, so both are read. A missing
 * history is accepted only while the seed of lost paths still exists, on the deploys before the first one.
 * After that, finding none means both were lost, and a new history would drop every old path, so this throws.
 */
export function publishedHistoryPaths(historyTexts: (string | undefined)[], seedExists: boolean): string[] {
    const found = historyTexts.filter((text): text is string => text !== undefined)
    if (found.length > 0) {
        return found.flatMap(text => parsePathHistory(text))
    }
    if (seedExists) {
        return []
    }
    throw new Error(`No ${PATH_HISTORY_FILE} on the live site or in the last deploy. Restore it, or old URLs end in a 404.`)
}

/** The paths in a published history file. Throws when the file is not one. */
export function parsePathHistory(text: string): string[] {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed !== 'object' || parsed === null || !('paths' in parsed) || !Array.isArray(parsed.paths)) {
        throw new Error(`${PATH_HISTORY_FILE} has no paths list.`)
    }
    return parsed.paths.filter((path: unknown): path is string => typeof path === 'string')
}
