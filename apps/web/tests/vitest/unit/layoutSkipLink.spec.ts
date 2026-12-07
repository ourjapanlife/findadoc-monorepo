import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const layoutsDir = join(rootDir, 'layouts')

/** Layouts whose page renders its own header and then `<main>`, so the target lives in the page. */
const MAIN_IN_PAGE: Record<string, string> = {
    'clinic-landing.vue': join(rootDir, 'components', 'clinic', 'ClinicLanding.vue')
}

const MAIN_TARGET = /<main\s+:id="MAIN_CONTENT_ID"\s+tabindex="-1"/

describe('layout skip links', () => {
    const layouts = readdirSync(layoutsDir).filter(file => file.endsWith('.vue'))

    it('finds the layouts', () => {
        expect(layouts.length).toBeGreaterThan(0)
    })

    it.each(layouts)('%s renders the skip link', file => {
        expect(readFileSync(join(layoutsDir, file), 'utf8')).toMatch(/<SkipLink\s*\/>/)
    })

    it.each(layouts)('%s has a focusable main-content target', file => {
        const layout = readFileSync(join(layoutsDir, file), 'utf8')
        const targetFile = MAIN_IN_PAGE[file]
        if (targetFile === undefined) {
            expect(layout).toMatch(MAIN_TARGET)
            return
        }
        expect(layout).not.toMatch(/<main\b/)
        expect(readFileSync(targetFile, 'utf8')).toMatch(MAIN_TARGET)
    })
})
