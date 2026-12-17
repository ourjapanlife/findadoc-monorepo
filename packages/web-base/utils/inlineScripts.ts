import { createHash } from 'node:crypto'

/** A classic or module script with a body and no `src`. JSON data blocks are not run, so they stay. */
const INLINE_SCRIPT = /<script(\s[^>]*)?>([\s\S]*?)<\/script>/g

export type ExternalScript = { path: string, contents: string }

/** A file name from the script's contents, so the same script keeps the same name across builds. */
export function inlineScriptFileName(body: string): string {
    return `inline-${createHash('sha256').update(body).digest('hex').slice(0, 16)}.js`
}

function isRunnableInline(attributes: string, body: string): boolean {
    if (body.trim() === '' || /\ssrc\s*=/.test(attributes)) {
        return false
    }
    const type = /\stype\s*=\s*["']?([^"'\s>]+)/.exec(attributes)?.[1]?.toLowerCase()
    return type === undefined || type === 'text/javascript' || type === 'module'
}

/**
 * Moves every inline script in a page into its own file, so the Content-Security-Policy can be
 * `script-src 'self'` with no hash that changes each build. Each script keeps its place and its
 * attributes, so it still runs in the same order. Files are named by their contents.
 */
export function externalizeInlineScripts(html: string, assetsPath: string): { html: string, scripts: ExternalScript[] } {
    const scripts: ExternalScript[] = []
    const rewritten = html.replace(INLINE_SCRIPT, (tag: string, attributes: string | undefined, body: string) => {
        const attrs = attributes ?? ''
        if (!isRunnableInline(attrs, body)) {
            return tag
        }
        const path = `${assetsPath}${inlineScriptFileName(body)}`
        scripts.push({ path, contents: body })
        return `<script${attrs} src="${path}"></script>`
    })

    return { html: rewritten, scripts }
}

/** Inline types the policy also blocks, and that cannot move to a file: an import map has no `src`. */
const BLOCKED_INLINE_TYPES = new Set(['importmap', 'speculationrules'])

/** True when the page still has an inline script that `script-src 'self'` would block. */
export function hasBlockedInlineScript(html: string): boolean {
    return [...html.matchAll(INLINE_SCRIPT)].some(([, attributes = '', body = '']) => {
        const type = /\stype\s*=\s*["']?([^"'\s>]+)/.exec(attributes)?.[1]?.toLowerCase()
        return isRunnableInline(attributes, body) || (type !== undefined && BLOCKED_INLINE_TYPES.has(type))
    })
}
