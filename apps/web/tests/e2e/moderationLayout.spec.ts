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

    for (const path of ['/my-page/create-healthcare-professional', '/my-page/create-facility']) {
        test(`${path} scrolls in one panel, never the page as well`, async ({ page }) => {
            await page.goto(path)
            await expect(page.getByTestId('moderation-page')).toBeVisible({ timeout: 30_000 })
            await expect(page.locator('form')).toBeVisible()

            await expect.poll(() => verticalScrollers(page)).toEqual(['div'])
        })
    }
})
