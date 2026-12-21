/**
 * Write redirects from old clinic and doctor URLs to their current pages, before the site is published.
 *
 * Usage: tsx scripts/writeMovedRedirects.ts <site folder>
 *
 * A clinic or doctor URL ends in its id, and the slug before it follows the name and city. When a moderator
 * fixes either, the URL changes and the old one would be a 404. The old paths come from the history the
 * live site published last deploy, the live sitemap, and `lostDirectoryPaths.json`: paths that were already
 * lost before the history existed. Run it on production only, after the shards are merged and before the
 * slashed-URL redirects.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SITE_ORIGIN } from '@findadoc/web-base/utils/site'
import {
    parsePathHistory,
    PATH_HISTORY_FILE,
    sitemapPaths,
    writeMovedRedirects
} from '../utils/nuxt/movedDirectoryRedirects'

const FETCH_TIMEOUT_MS = 30_000

async function fetchText(path: string): Promise<string | undefined> {
    const response = await fetch(`${SITE_ORIGIN}${path}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) })
    if (response.status === 404) {
        return undefined
    }
    if (!response.ok) {
        throw new Error(`${path} answered ${response.status}.`)
    }
    return response.text()
}

async function main() {
    const [site] = process.argv.slice(2)
    if (!site) {
        throw new Error('Pass the generated site folder.')
    }
    const history = await fetchText(`/${PATH_HISTORY_FILE}`)
    const sitemap = await fetchText('/sitemap.xml')
    if (sitemap === undefined) {
        throw new Error('The live site has no sitemap.xml.')
    }
    const lost = await readFile(join(import.meta.dirname, 'lostDirectoryPaths.json'), 'utf8')
    const oldPaths = [
        ...history === undefined ? [] : parsePathHistory(history),
        ...sitemapPaths(sitemap),
        ...parsePathHistory(lost)
    ]
    const written = await writeMovedRedirects(site, oldPaths)
    console.info(`[moved redirects] ${written} old paths redirect, from ${oldPaths.length} known paths`
      + `${history === undefined ? ' (no published history yet)' : ''}`)
}

main().catch((error: unknown) => {
    console.error(`[moved redirects] ${error instanceof Error ? error.message : 'failed'}`)
    process.exitCode = 1
})
