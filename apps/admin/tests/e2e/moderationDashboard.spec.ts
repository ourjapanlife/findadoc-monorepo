import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type Page, type Route } from '@playwright/test'
import { test } from './fixtures'
import { showOnlySubmissionQueue, submissionStatusChip } from './moderationFilters'

function isApiRequest(url: URL): boolean {
    return (url.hostname === '127.0.0.1' && url.port === '4000')
      || (url.hostname === 'localhost' && url.port === '4000')
}

/** Answers the submission list and count requests with `answer` while it returns a body. */
async function routeSubmissionLists(page: Page, answer: () => object | null) {
    await page.route(isApiRequest, async (route: Route) => {
        const body = answer()
        if (!(route.request().postData() ?? '').includes('SubmissionsAndCount') || body === null) {
            await route.continue()
            return
        }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    })
}

async function openDashboard(page: Page, query: string) {
    await page.setViewportSize({ width: 1728, height: 1077 })
    await page.goto(`/submissions${query.replace(/^&/, '?')}`)
    await page.waitForLoadState('domcontentloaded')
    await expect(submissionStatusChip(page)).toBeVisible({ timeout: 30_000 })
}

test.describe('Moderation dashboard', () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/submissions')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('admin-top-nav')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('admin-nav-submissions')).toBeVisible({ timeout: 30_000 })
        await expect(submissionStatusChip(page)).toBeVisible()
    })

    test('moves between Submissions, Facilities, and Healthcare professionals from the header',
         async ({ page }) => {
             await page.getByTestId('admin-nav-facilities').click()
             await expect(page.getByRole('link', { name: new RegExp(enUS.modListTopbar.addFacility, 'i') })).toBeVisible()

             await page.getByTestId('admin-nav-healthcare-professionals').click()
             await expect(page.getByRole('link', { name: new RegExp(enUS.modListTopbar.addHealthcareProfessional, 'i') }))
                 .toBeVisible()

             await page.getByTestId('admin-nav-submissions').click()
             await expect(submissionStatusChip(page)).toBeVisible()
         })

    test('shows scope link for read:submissions when granted', async ({ page }) => {
        await expect(page.getByTestId('admin-nav-submissions')).toBeVisible({ timeout: 30_000 })
    })

    test('shows the submission queues New, Under review, Approved, Declined, and User feedback',
         async ({ page }) => {
             // Every queue is listed. New and User feedback, the work waiting for a moderator, start ticked.
             const chip = submissionStatusChip(page)
             await expect(chip).toHaveAttribute('data-active', 'false')
             await chip.click()
             const menu = page.getByTestId('mod-submission-status-filter-menu')
             for (const label of [
                 enUS.modSections.new,
                 enUS.modSections.forReview,
                 enUS.modSections.approved,
                 enUS.modSections.rejected,
                 enUS.modSections.userFeedback
             ]) {
                 await expect(menu.getByRole('checkbox', { name: new RegExp(label, 'i') })).toBeVisible()
             }
             await expect(page.getByTestId('mod-submission-status-filter-option-NEW')).toBeChecked()
             await expect(page.getByTestId('mod-submission-status-filter-option-USER_FEEDBACK')).toBeChecked()
             await expect(page.getByTestId('mod-submission-status-filter-option-APPROVED')).not.toBeChecked()
         })
})

test.describe('Moderation dashboard on a phone', () => {
    test('keeps the search reachable and moves between sections from the menu', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 700 })
        await page.goto('/submissions')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('admin-top-nav')).toBeVisible({ timeout: 30_000 })

        const search = page.getByTestId('mod-submission-search-input')
        await search.scrollIntoViewIfNeeded()
        await expect(search).toBeInViewport()

        await page.getByTestId('admin-menu-button').click()
        await page.getByTestId('admin-menu-facilities').click()
        await expect(page).toHaveURL(/\/facilities$/)
        await search.scrollIntoViewIfNeeded()
        await expect(search).toBeInViewport()
    })
})

test.describe('Moderation work queue', () => {
    test.describe.configure({ timeout: 120_000 })

    test('opens on New and User feedback with a Status column', async ({ page }) => {
        await openDashboard(page, '')

        await submissionStatusChip(page).click()
        await expect(page.getByTestId('mod-submission-status-filter-option-NEW')).toBeChecked()
        await expect(page.getByTestId('mod-submission-status-filter-option-USER_FEEDBACK')).toBeChecked()
        await page.keyboard.press('Escape')
        // Listings and corrections share the list, so the column tells them apart.
        await expect(page.locator('thead th', { hasText: enUS.moderationTable.status })).toHaveCount(1)
        await expect(page).not.toHaveURL(/[?&](page|queues)=/)
    })

    test('searches every row on the server from a later page, and keeps it across a reload', async ({ page }) => {
        // New and under-review listings, ten to a page, so the seed fills a second page. Listings
        // only: a correction's row names its reasons, which are not searchable text.
        await openDashboard(page, '&queues=NEW,FOR_REVIEW&size=10&page=2')
        await expect(page).toHaveURL(/page=2/)
        const firstOnPage = page.getByTestId('mod-submission-list-item-1')
        await expect(firstOnPage).toBeVisible({ timeout: 30_000 })
        const name = (await firstOnPage.innerText()).trim()
        expect(name).not.toBe('')

        const searched = page.waitForResponse(response => (response.request().postData() ?? '')
            .includes(`"query":${JSON.stringify(name)}`))
        await page.getByTestId('mod-submission-search-input').fill(name)
        await searched

        await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(name)
        await expect(page).not.toHaveURL(/page=/)
        // Seeded names can repeat or contain one another, so every row holds the name.
        await expect(page.getByTestId('mod-submission-list-item-1')).toContainText(name)

        await page.reload()
        await expect(page.getByTestId('mod-submission-search-input')).toHaveValue(name, { timeout: 30_000 })
        await expect(page.getByTestId('mod-submission-list-item-1')).toContainText(name, { timeout: 30_000 })
    })

    test('shows a translated error with Retry when the list fails, and loads on Retry', async ({ page }) => {
        let failing = true
        await routeSubmissionLists(page, () => failing
            ? { data: null, errors: [{ message: 'down', extensions: { code: 'INTERNAL_SERVER_ERROR' } }] }
            : null)
        await openDashboard(page, '')

        await expect(page.getByTestId('mod-table-error')).toContainText(enUS.moderationListErrors.submissions)
        await expect(page.getByTestId('mod-table-empty')).toHaveCount(0)

        failing = false
        await page.getByTestId('mod-table-retry').click()
        await expect(page.getByTestId('mod-table-error')).toHaveCount(0)
        await expect(page.getByTestId('mod-submission-list-item-1')).toBeVisible({ timeout: 30_000 })
    })

    test('says the queues are empty when they are, and names the queue when only one is shown', async ({ page }) => {
        await routeSubmissionLists(page, () => ({ data: { submissions: [], submissionsTotalCount: 0 } }))
        await openDashboard(page, '')

        await expect(page.getByTestId('mod-table-empty')).toContainText(enUS.modPanelSubmissionList.emptyQueues)
        await expect(page.getByTestId('mod-table-clear-search')).toHaveCount(0)

        await showOnlySubmissionQueue(page, 'NEW')
        await expect(page.getByTestId('mod-table-empty')).toContainText(enUS.modPanelSubmissionList.emptyNew)
    })

    test('names a search with no results and clears it', async ({ page }) => {
        const query = 'zz-no-such-submission-139'
        await openDashboard(page, `&q=${query}`)

        await expect(page.getByTestId('mod-table-no-results'))
            .toHaveText(enUS.moderationTable.noResults.replace('{q}', query), { timeout: 30_000 })
        await page.getByTestId('mod-table-clear-search').click()

        await expect(page).not.toHaveURL(/q=/)
        await expect(page.getByTestId('mod-submission-search-input')).toHaveValue('')
        await expect(page.getByTestId('mod-table-no-results')).toHaveCount(0)
    })
})
