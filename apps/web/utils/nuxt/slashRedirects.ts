import { existsSync } from 'node:fs'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { SITE_ORIGIN } from '../site'

/** Files every shard writes the same, which are not pages with a URL of their own. */
const NOT_PAGES = new Set(['200.html', '404.html'])

function escapeAttribute(value: string): string {
    return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

/**
 * The file served at a page's slashed URL (`/tokyo/`): an instant redirect to the slashless page, with that
 * page as its canonical. Search engines read an instant meta refresh as a permanent redirect.
 */
export function slashRedirectHtml(pagePath: string): string {
    const target = escapeAttribute(pagePath)
    const canonical = escapeAttribute(`${SITE_ORIGIN}${pagePath}`)
    return [
        '<!DOCTYPE html>',
        '<html><head><meta charset="utf-8">',
        `<link rel="canonical" href="${canonical}">`,
        `<meta http-equiv="refresh" content="0; url=${target}">`,
        `</head><body><a href="${target}">${target}</a></body></html>`,
        ''
    ].join('\n')
}

async function htmlFiles(dir: string): Promise<string[]> {
    const entries = await readdir(dir, { withFileTypes: true })
    const nested = await Promise.all(entries.map(async entry => {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) {
            return entry.name === '_nuxt' ? [] : htmlFiles(path)
        }
        return entry.name.endsWith('.html') ? [path] : []
    }))
    return nested.flat()
}

/**
 * Pages are slashless files (`tokyo.html`), so `/tokyo/` has no file. Writes `tokyo/index.html` as a
 * redirect to `/tokyo` for every page in `publicDir`. A real `index.html` is never replaced.
 * Returns how many it wrote, or 0 when nothing was generated.
 */
export async function writeSlashRedirects(publicDir: string): Promise<number> {
    // Nitro also closes when nothing was generated (dev, tests); there is no folder then.
    if (!existsSync(publicDir)) {
        return 0
    }
    let written = 0
    for (const file of await htmlFiles(publicDir)) {
        const name = relative(publicDir, file).split(sep).join('/')
        if (NOT_PAGES.has(name) || name === 'index.html' || name.endsWith('/index.html')) {
            continue
        }
        const pagePath = `/${name.slice(0, -'.html'.length)}`
        const target = join(publicDir, ...pagePath.slice(1).split('/'), 'index.html')
        if (existsSync(target)) {
            continue
        }
        await mkdir(join(target, '..'), { recursive: true })
        await writeFile(target, slashRedirectHtml(pagePath))
        written += 1
    }
    return written
}
