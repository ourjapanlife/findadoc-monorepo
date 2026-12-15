import { expect, type Page } from '@playwright/test'
import { test } from './fixtures'

/** Every element that scrolls vertically right now, the document included, by tag and test id. */
function verticalScrollers(page: Page) {
    return page.evaluate(() => [document.documentElement, ...document.body.querySelectorAll('*')]
        .filter(element => {
            const overflowY = getComputedStyle(element).overflowY
            const scrollable = element === document.documentElement || /auto|scroll/.test(overflowY)
            return scrollable && element.getClientRects().length > 0 && element.scrollHeight > element.clientHeight + 1
        })
        .map(element => element.tagName.toLowerCase()))
}

test.describe('Moderation layout', () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
    })

    // On a wide screen the app fits the window and only the form's panel scrolls. A second
    // scroller (the page as well) would trap the wheel and hide the form's end.
    for (const path of ['/healthcare-professionals/new', '/facilities/new']) {
        test(`${path} scrolls in one panel, never the page as well`, async ({ page }) => {
            await page.goto(path)
            await expect(page.getByTestId('moderation-page')).toBeVisible({ timeout: 30_000 })
            await expect(page.locator('form')).toBeVisible()

            await expect.poll(() => verticalScrollers(page)).toEqual(['div'])
        })
    }

    test('a list scrolls its rows and keeps the header, the filters, and the pager on screen', async ({ page }) => {
        // A short window, so the seeded rows are sure to overflow it.
        await page.setViewportSize({ width: 1440, height: 520 })
        await page.goto('/facilities')
        await expect(page.locator('tbody tr').first()).toBeVisible({ timeout: 30_000 })

        await expect.poll(() => verticalScrollers(page)).toEqual(['div'])
        await page.locator('tbody').hover()
        await page.mouse.wheel(0, 2000)
        await expect(page.getByTestId('admin-top-nav')).toBeInViewport()
        await expect(page.getByTestId('moderation-page').locator('> div').first()).toBeInViewport()
        await expect(page.getByTestId('mod-table-pagination')).toBeInViewport()
    })
})
