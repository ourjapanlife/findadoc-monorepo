/**
 * Write redirects from old clinic and doctor URLs to their current pages, before the site is published.
 *
 * Usage: tsx scripts/writeMovedRedirects.ts <site folder> [--history <file>]...
 *
 * A clinic or doctor URL ends in its id, and the slug before it follows the name and city. When a moderator
 * fixes either, the URL changes and the old one would be a 404. The old paths come from the history the
 * live site published last deploy, the live sitemap, and `lostDirectoryPaths.json`: paths that were already
 * lost before the history existed. Run it on production only, after the shards are merged and before the
 * slashed-URL redirects.
 *
 * `--history` adds a history file the last deploy kept outside the site (a workflow artifact), so a rollback
 * of the site, which brings back an older live history, loses no path. At least one history is required: a
 * deploy without any would publish a new one that has lost every old path. While `lostDirectoryPaths.json`
 * exists, none is the first deploy and is accepted; delete that file once production has published one.
 * The sitemap is only a second source, so a missing one warns.
 */
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'
import { SITE_ORIGIN } from '@findadoc/web-base/utils/site'
import {
    parsePathHistory,
    PATH_HISTORY_FILE,
    publishedHistoryPaths,
    sitemapPaths,
    writeMovedRedirects
} from '../utils/nuxt/movedDirectoryRedirects'

const FETCH_TIMEOUT_MS = 30_000
const FETCH_ATTEMPTS = 4
const RETRY_WAIT_MS = 10_000
const SEED_FILE = join(import.meta.dirname, 'lostDirectoryPaths.json')

/** A live file's text, or undefined when it answers 404. Retries anything else, then throws. */
async function fetchText(path: string): Promise<string | undefined> {
    let reason = ''
    for (let attempt = 1; attempt <= FETCH_ATTEMPTS; attempt += 1) {
        try {
            const response = await fetch(`${SITE_ORIGIN}${path}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
            if (response.status === 404) {
                return undefined
            }
            if (response.ok) {
                return await response.text()
            }
            reason = `answered ${response.status}`
        } catch (error) {
            reason = error instanceof Error ? error.name : 'failed'
        }
        if (attempt < FETCH_ATTEMPTS) {
            await sleep(RETRY_WAIT_MS)
        }
    }
    throw new Error(`${path} ${reason} after ${FETCH_ATTEMPTS} attempts.`)
}

/** A history file the last deploy kept, or undefined when that deploy kept none. */
async function keptHistory(file: string): Promise<string | undefined> {
    if (!existsSync(file)) {
        console.warn(`[moved redirects] No kept history at ${file}; using the live one.`)
        return undefined
    }
    return readFile(file, 'utf8')
}

async function liveSitemapPaths(): Promise<string[]> {
    try {
        const sitemap = await fetchText('/sitemap.xml')
        if (sitemap !== undefined) {
            return sitemapPaths(sitemap)
        }
        console.warn('[moved redirects] The live site has no sitemap.xml; using the history alone.')
    } catch (error) {
        console.warn(`[moved redirects] ${error instanceof Error ? error.message : 'sitemap failed'} Using the history alone.`)
    }
    return []
}

async function main() {
    const { values, positionals } = parseArgs({
        allowPositionals: true,
        options: { history: { type: 'string', multiple: true } }
    })
    const [site] = positionals
    if (!site) {
        throw new Error('Pass the generated site folder.')
    }
    const kept = await Promise.all((values.history ?? []).map(file => keptHistory(file)))
    const seedExists = existsSync(SEED_FILE)
    const history = publishedHistoryPaths([await fetchText(`/${PATH_HISTORY_FILE}`), ...kept], seedExists)
    const seed = seedExists ? parsePathHistory(await readFile(SEED_FILE, 'utf8')) : []
    const oldPaths = [...history, ...await liveSitemapPaths(), ...seed]
    const written = await writeMovedRedirects(site, oldPaths)
    console.info(`[moved redirects] ${written} old paths redirect, from ${oldPaths.length} known paths`
      + `${history.length === 0 ? ' (no published history yet)' : ''}`)
}

main().catch((error: unknown) => {
    console.error(`[moved redirects] ${error instanceof Error ? error.message : 'failed'}`)
    process.exitCode = 1
})
