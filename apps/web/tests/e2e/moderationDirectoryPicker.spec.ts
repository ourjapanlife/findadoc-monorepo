import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type Page, type Request, type Route } from '@playwright/test'
import { test } from './fixtures'

/**
 * The picker used to filter the first loaded page in the browser.
 * A name from the next list page has to come back from a directory query.
 */
test.describe('Moderation directory search pickers', () => {
    test.describe.configure({ timeout: 120_000 })

    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/my-page?view=submissions')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('mod-access-panel')).toBeVisible({ timeout: 30_000 })
    })

    test('facility picker finds a clinic from the next list page', async ({ page }) => {
        const name = await nameOnSecondPage(page, 'access-page-link-moderation-facilities', 'mod-facility-list-item-1')
        await page.goto('/my-page/create-healthcare-professional')
        await expect(page.getByTestId('mod-healthcare-professional-section-facilities')).toBeVisible()
        await expectDirectorySearch(
            page,
            'mod-healthcare-professional-section-facilities',
            name
        )
    })

    test('professional picker finds a person from the next list page', async ({ page }) => {
        const label = await nameOnSecondPage(
            page,
            'access-page-link-moderation-healthcare-professionals',
            'mod-healthcare-professional-list-item-1'
        )
        const name = label.split(/\s+/).find(part => part.length > 0) ?? label
        await page.goto('/my-page/create-facility')
        await expect(page.getByTestId('mod-facility-section-doctor-search')).toBeVisible()
        await expectDirectorySearch(page, 'mod-facility-section-doctor-search', name)
    })

    test('says the search failed when the directory query errors', async ({ page }) => {
        const query = 'zz-picker-search-fails'
        await page.route(isApiRequest, async (route: Route) => {
            if (directoryQuery(route.request(), query)) {
                await route.abort('failed')
                return
            }
            await route.continue()
        })
        await page.goto('/my-page/create-facility')
        const input = page.getByTestId('mod-facility-section-doctor-search').locator('input')
        await input.scrollIntoViewIfNeeded()
        await input.fill(query)

        await expect(page.getByTestId('mod-search-bar-search-failed')).toHaveText(enUS.modSearchBar.searchFailed)
        await expect(page.getByTestId('mod-search-bar-search-no-match')).toHaveCount(0)
    })
})

test.describe('Moderation picker keyboard and labels', () => {
    test.describe.configure({ timeout: 120_000 })

    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/my-page/create-healthcare-professional')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId(LANGUAGES_TEST_ID)).toBeVisible({ timeout: 30_000 })
    })

    test('Escape closes the list, Enter then does nothing, and ArrowDown or typing opens it', async ({ page }) => {
        const picker = languagePicker(page)
        const input = page.getByTestId(LANGUAGES_TEST_ID).locator('input')
        const status = page.getByTestId(LANGUAGES_TEST_ID).getByTestId('mod-search-bar-status')
        await input.scrollIntoViewIfNeeded()
        await input.focus()

        await expect(input).toHaveAttribute('aria-expanded', 'true')
        await expect(page.getByRole('listbox')).toBeVisible()
        await expect(status).toHaveText(/\d+ results/)

        // A new professional starts with Japanese chosen.
        const tokens = picker.getByTestId('mod-token')
        const chosenBefore = await tokens.count()

        await input.press('Escape')
        await expect(input).toHaveAttribute('aria-expanded', 'false')
        await expect(page.getByRole('listbox')).toHaveCount(0)
        await expect(input).toBeFocused()

        await input.press('Enter')
        await expect(tokens).toHaveCount(chosenBefore)

        await input.press('ArrowDown')
        await expect(input).toHaveAttribute('aria-expanded', 'true')

        await input.press('Escape')
        await input.pressSequentially('Fren')
        await expect(input).toHaveAttribute('aria-expanded', 'true')
        await expect(page.getByTestId('mod-search-bar-search-result').filter({ hasText: 'French' }).first())
            .toBeVisible()
    })

    test('a chosen language has a × that removes it', async ({ page }) => {
        const picker = languagePicker(page)
        const input = page.getByTestId(LANGUAGES_TEST_ID).locator('input')
        const tokens = picker.getByTestId('mod-token')
        await input.scrollIntoViewIfNeeded()
        // A new professional starts with Japanese chosen. Remove everything to reach the empty state.
        const chosenBefore = await tokens.count()
        await input.fill('French')
        await expect(page.getByTestId('mod-search-bar-search-result').first()).toBeVisible()
        await input.press('Enter')

        const french = tokens.filter({ hasText: 'French' })
        await expect(tokens).toHaveCount(chosenBefore + 1)
        const remove = french.getByTestId('mod-token-remove')
        await expect(remove).toHaveAttribute('aria-label', /^Remove /)
        await remove.click()
        await expect(french).toHaveCount(0)

        for (let left = chosenBefore; left > 0; left -= 1) {
            await tokens.first().getByTestId('mod-token-remove').click()
            await expect(tokens).toHaveCount(left - 1)
        }
        await expect(picker.getByTestId('mod-token-list-empty')).toHaveText(enUS.modTokenList.noneSelected)
    })

    test('the spoken-language list does not offer "und"', async ({ page }) => {
        const input = page.getByTestId(LANGUAGES_TEST_ID).locator('input')
        await input.scrollIntoViewIfNeeded()
        await input.focus()
        const results = page.getByTestId('mod-search-bar-search-result')
        await expect(results.first()).toBeVisible()
        await expect(results.filter({ hasText: enUS.localeErrors.notFound })).toHaveCount(0)

        await input.fill('und')
        await expect(results.filter({ hasText: enUS.localeErrors.notFound })).toHaveCount(0)
    })

    test('license pickers show degree names, not bare codes', async ({ page }) => {
        const primary = page.getByTestId('mod-healthcare-professional-primary-license')
        await expect(primary.locator('option', { hasText: `${enUS.degreeNames.MD} (MD)` })).toHaveCount(1)

        const credentials = page.getByTestId('mod-healthcare-professional-additional-credentials').locator('input')
        await credentials.scrollIntoViewIfNeeded()
        await credentials.fill('public health')
        await expect(page.getByTestId('mod-search-bar-search-result'))
            .toHaveText([`${enUS.degreeNames.MPH} (MPH)`])
    })
})

const LANGUAGES_TEST_ID = 'mod-healthcare-professional-section-spoken-locales'

function languagePicker(page: Page) {
    return page.locator('.mod-picker').filter({ has: page.getByTestId(LANGUAGES_TEST_ID) })
}

function isApiRequest(url: URL): boolean {
    return (url.hostname === '127.0.0.1' && url.port === '4000')
      || (url.hostname === 'localhost' && url.port === '4000')
}

async function nameOnSecondPage(page: Page, navTestId: string, rowTestId: string): Promise<string> {
    await page.getByTestId(navTestId).click()
    const firstRow = page.getByTestId(rowTestId)
    await expect(firstRow).toBeVisible({ timeout: 30_000 })
    // Numbered page buttons hide when the pager is narrow. Ten rows makes a second page, and the arrow stays.
    const nextPage = page.getByTestId('mod-pagination-next')
    await page.locator('#items-per-page-select').selectOption('10')
    await expect(nextPage.locator('..')).toContainText('1-10')
    const firstPageName = (await firstRow.innerText()).trim()
    await expect(nextPage).toBeEnabled()
    await nextPage.click()
    await expect(nextPage.locator('..')).toContainText('11-')
    await expect(firstRow).not.toHaveText(firstPageName)
    return (await firstRow.innerText()).trim()
}

async function expectDirectorySearch(page: Page, inputTestId: string, name: string) {
    const query = name.toLowerCase()
    const searchRequest = page.waitForRequest(request => directoryQuery(request, query))
    const input = page.getByTestId(inputTestId).locator('input')
    await input.scrollIntoViewIfNeeded()
    await input.fill(name)
    await searchRequest
    await expect(page.getByTestId('mod-search-bar-search-result').filter({ hasText: name })).toBeVisible()
}

function directoryQuery(request: Request, query: string): boolean {
    if (request.method() !== 'POST') {
        return false
    }
    const raw = request.postData()
    if (raw === null || !raw.includes(query)) {
        return false
    }
    try {
        const body: unknown = JSON.parse(raw)
        const entries = Array.isArray(body) ? body : [body]
        return entries.some(entry => {
            if (typeof entry !== 'object' || entry === null || !('variables' in entry)) {
                return false
            }
            const variables = entry.variables
            if (typeof variables !== 'object' || variables === null || !('listFilters' in variables)) {
                return false
            }
            const filters = variables.listFilters
            return typeof filters === 'object'
              && filters !== null
              && 'query' in filters
              && filters.query === query
        })
    } catch {
        return false
    }
}
