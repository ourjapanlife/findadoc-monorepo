import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect } from '@playwright/test'
import { test } from './fixtures'
import { PAGE_META_TITLE_ROUTES, type PageMetaTitleKey } from '../../utils/pageTitles'
import { formatPageTitle, SITE_TITLE } from '@findadoc/web-base/utils/site'

const titledPages = Object.entries(PAGE_META_TITLE_ROUTES) as [PageMetaTitleKey, string][]

test.describe('Page titles', () => {
    test('every mapped page has a unique branded title under 60 characters', async ({ page }) => {
        const titles: string[] = []

        for (const [key, path] of titledPages) {
            const expected = formatPageTitle(enUS.pageMeta[key])

            await page.goto(path)
            // /search is client-only after generate, so the HTML shell still has the
            // nuxt.config fallback until useHead runs. toHaveTitle waits for that.
            await expect(page).toHaveTitle(expected)
            if (path === '/search') {
                // Wait for the directory to settle: the search page's router.replace otherwise
                // interrupts the next goto (WebKit). Results, an empty list, or an error all mean
                // it has; the title does not need rows. The API read may take 20 seconds a try.
                const settled = page.getByTestId('search-result-card').first()
                    .or(page.getByTestId('search-empty'))
                    .or(page.getByTestId('search-load-error'))
                await expect(settled).toBeVisible({ timeout: 45_000 })
            }
            expect(expected, path).toContain(SITE_TITLE)
            expect(expected.length, `${path}: ${expected}`).toBeLessThanOrEqual(60)
            expect(expected, path).not.toBe(`${SITE_TITLE} · ${SITE_TITLE}`)

            titles.push(expected)
        }

        expect(new Set(titles).size).toBe(titles.length)
    })
})
