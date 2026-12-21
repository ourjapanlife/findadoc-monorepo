import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { localeCodeFromPath } from '@findadoc/web-base/utils/localePath'
import { SITE_ORIGIN, SITE_TITLE } from '@findadoc/web-base/utils/site'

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
        `<html lang="${localeCodeFromPath(pagePath)}"><head><meta charset="utf-8">`,
        `<title>${SITE_TITLE}</title>`,
        `<link rel="canonical" href="${canonical}">`,
        `<meta http-equiv="refresh" content="0; url=${target}">`,
        `</head><body><a href="${target}">${target}</a></body></html>`,
        ''
    ].join('\n')
}

/** Every `.html` file under `dir`, outside the build assets. */
export async function htmlFiles(dir: string): Promise<string[]> {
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
    // No generated site, nothing to redirect.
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

const SPA_FALLBACK = '200.html'
const NOINDEX_META = '<meta name="robots" content="noindex">'

/**
 * Mark the app shell (`200.html`) noindex and English before JavaScript runs. Amplify serves it for the
 * client-only routes (sign-in, account, booking, dashboards), and at `/200` itself, so a crawler that
 * does not run the app would otherwise see an indexable copy of the home page head.
 */
export function markSpaFallbackHtml(html: string): string {
    const withLang = /<html(?![^>]*\blang=)/u.test(html) ? html.replace(/<html/u, '<html lang="en-US"') : html
    if (withLang.includes('name="robots"')) {
        return withLang
    }
    return withLang.replace(/<head>/u, `<head>${NOINDEX_META}`)
}

/** Rewrites `200.html` in `publicDir` with `markSpaFallbackHtml`. Returns false when there is no such file. */
export async function markSpaFallback(publicDir: string): Promise<boolean> {
    const file = join(publicDir, SPA_FALLBACK)
    if (!existsSync(file)) {
        return false
    }
    await writeFile(file, markSpaFallbackHtml(await readFile(file, 'utf8')))
    return true
}
