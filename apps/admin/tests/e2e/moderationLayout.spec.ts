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

    // The admin page scrolls as a whole under its sticky header. What must never happen is a
    // second scroller inside it, which traps the wheel and hides the form's end.
    for (const path of ['/healthcare-professionals/new', '/facilities/new']) {
        test(`${path} scrolls once, never a panel inside the page as well`, async ({ page }) => {
            await page.goto(path)
            await expect(page.getByTestId('moderation-page')).toBeVisible({ timeout: 30_000 })
            await expect(page.locator('form')).toBeVisible()

            await expect.poll(() => verticalScrollers(page)).toEqual(['html'])
        })
    }
})
