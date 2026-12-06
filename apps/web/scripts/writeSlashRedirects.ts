/**
 * Write the slashed-URL redirect files into a generated site before it is published to Amplify.
 *
 * Usage: tsx scripts/writeSlashRedirects.ts <site folder>
 *
 * It also marks the app shell (`200.html`) noindex, which Amplify serves for client-only routes.
 *
 * Amplify serves `/about` from `about.html` and `/about/` from `about/index.html`. Local `serve` prefers
 * `about/index.html` for `/about`, which would redirect the page to itself, so generate does not write them.
 */
import { markSpaFallback, writeSlashRedirects } from '../utils/nuxt/slashRedirects'

async function main() {
    const [site] = process.argv.slice(2)
    if (!site) {
        throw new Error('Pass the generated site folder.')
    }
    const written = await writeSlashRedirects(site)
    if (written === 0) {
        throw new Error(`${site} has no pages to redirect to.`)
    }
    console.info(`[slash redirects] ${written} pages`)
    if (!await markSpaFallback(site)) {
        throw new Error(`${site} has no 200.html app shell.`)
    }
}

main().catch((error: unknown) => {
    console.error(`[slash redirects] ${error instanceof Error ? error.message : 'failed'}`)
    process.exitCode = 1
})
