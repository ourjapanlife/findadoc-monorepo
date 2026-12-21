import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const COMMENT_MARKER = '<!-- amplify-preview -->'

// Performance is left out: one run on a shared runner swings too much from run to run to compare.
const CATEGORIES = [
    ['accessibility', 'Accessibility'],
    ['best-practices', 'Best practices'],
    ['seo', 'SEO'],
]

const MISSING = '—'

export function previewComment({ previewUrl, preview, production, productionUrl, reportsUrl }) {
    const lines = [COMMENT_MARKER, '', '## Preview', '', previewUrl, '']
    if (preview === null) {
        lines.push('Lighthouse did not finish for this preview. The site is published.', '')
        return lines.join('\n')
    }

    const compared = production !== null
    lines.push('Mobile Lighthouse scores for the homepage.')
    if (compared) {
        lines.push(`Compared with production at ${productionUrl}.`)
        lines.push('Change is the preview minus production. A higher score is better.')
    }
    lines.push('', scoreTable(preview, production), '')

    if (reportsUrl) {
        lines.push(`HTML reports for this run are attached to [the workflow run](${reportsUrl}).`, '')
    }
    return lines.join('\n')
}

export function loadReport(file) {
    if (!file || !existsSync(file)) {
        return null
    }
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    if (parsed?.categories) {
        return parsed
    }
    if (parsed?.lhr?.categories) {
        return parsed.lhr
    }
    return null
}

function scoreTable(preview, production) {
    const compared = production !== null
    const headers = compared ? ['Category', 'Preview', 'Production', 'Change'] : ['Category', 'Preview']
    const rows = CATEGORIES.map(([id, label]) => {
        const current = categoryScore(preview, id)
        const row = [label, current === null ? MISSING : String(current)]
        if (!compared) {
            return row
        }
        const live = categoryScore(production, id)
        row.push(live === null ? MISSING : String(live))
        row.push(current === null || live === null ? MISSING : formatSigned(current - live))
        return row
    })
    return table(headers, rows)
}

function categoryScore(report, id) {
    const score = report?.categories?.[id]?.score
    if (typeof score !== 'number') {
        return null
    }
    return Math.round(score * 100)
}

function formatSigned(delta) {
    if (delta > 0) {
        return `+${delta}`
    }
    return String(delta)
}

function table(headers, rows) {
    const divider = headers.map((_, index) => (index === 0 ? '---' : '---:')).join(' | ')
    const body = rows.map(row => `| ${row.join(' | ')} |`)
    return [`| ${headers.join(' | ')} |`, `| ${divider} |`, ...body].join('\n')
}

function argument(argv, name) {
    const index = argv.indexOf(name)
    if (index === -1) {
        return ''
    }
    return argv[index + 1] ?? ''
}

function main() {
    const argv = process.argv.slice(2)
    const previewUrl = argument(argv, '--preview-url')
    if (previewUrl === '') {
        process.stderr.write('preview-comment: --preview-url is required\n')
        process.exitCode = 1
        return
    }
    const body = previewComment({
        previewUrl,
        preview: loadReport(argument(argv, '--preview')),
        production: loadReport(argument(argv, '--production')),
        productionUrl: argument(argv, '--production-url'),
        reportsUrl: argument(argv, '--reports-url'),
    })
    process.stdout.write(`${body}\n`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
    main()
}
