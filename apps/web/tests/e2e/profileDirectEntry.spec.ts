import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type Page } from '@playwright/test'
import { test } from './fixtures'
import { formatPageTitle } from '@findadoc/web-base/utils/site'

const ROBOTS_META_PATTERN = /<meta\b[^>]*\bname=["']robots["'][^>]*>/gi

/**
 * Checks the robots tag in the HTML the server sent, before any script runs, and again in the page.
 * A tag that only client code adds would pass a DOM-only check, and a second robots tag could undo it.
 */
async function expectOnlyNoindex(page: Page, html: string) {
    const servedTags = html.match(ROBOTS_META_PATTERN) ?? []

    expect(servedTags).toHaveLength(1)
    expect(servedTags[0]).toMatch(/\bcontent=["']noindex["']/i)

    const robots = page.locator('meta[name="robots"]')

    await expect(robots).toHaveCount(1)
    await expect(robots).toHaveAttribute('content', 'noindex')
}

test.describe('Direct entry to dynamic routes', () => {
    test('loads a profile URL on first request', async ({ page }) => {
        const response = await page.goto('/u/direct-entry-user')

        expect(response?.status()).toBe(200)
        await expect(page).toHaveURL(/\/u\/direct-entry-user/)
        await expect(page.getByRole('heading', { name: enUS.profile.edit })).toBeVisible()
    })

    test('unknown paths return a real 404', async ({ page }) => {
        const response = await page.goto('/nonexistent-page-xyz')
        // Read the body first: the browser drops it once the page navigates.
        const html = await response?.text() ?? ''

        expect(response?.status()).toBe(404)
        await expect(page.getByRole('heading', { name: enUS.errorPage.title })).toBeVisible()
        await expectOnlyNoindex(page, html)
        // The served HTML names its language and says it is a missing page, before JavaScript runs.
        expect(html).toMatch(/<html[^>]*\blang="en/)
        expect(html).toContain(`<title>${formatPageTitle(enUS.errorPage.title)}</title>`)
        await expect(page).toHaveTitle(formatPageTitle(enUS.errorPage.title))
        // One chrome only — pages/404 used to nest error-layout inside default.
        await expect(page.getByTestId('top-nav')).toHaveCount(1)
        await expect(page.getByTestId('footer')).toHaveCount(1)
    })

    test('the /404 route shows the not-found page once', async ({ page }) => {
        const response = await page.goto('/404')
        const html = await response?.text() ?? ''

        await expect(page.getByRole('heading', { name: enUS.errorPage.title })).toBeVisible()
        await expectOnlyNoindex(page, html)
        await expect(page.getByTestId('top-nav')).toHaveCount(1)
        await expect(page.getByTestId('footer')).toHaveCount(1)
    })
})
