import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type Page, type Route } from '@playwright/test'
import { test } from './fixtures'
import { submissionStatusChip } from './moderationFilters'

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
    await page.goto(`/my-page?view=submissions${query}`)
    await page.waitForLoadState('domcontentloaded')
    await expect(submissionStatusChip(page)).toBeVisible({ timeout: 30_000 })
}

test.describe('Moderation dashboard', () => {
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/my-page?view=submissions')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('mod-access-panel')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('access-page-link-moderation-submissions')).toBeVisible({ timeout: 30_000 })
        await expect(submissionStatusChip(page)).toBeVisible()
    })

    test('shows access panel and primary view navigation for Submissions, Facilities, Healthcare Professionals',
         async ({ page }) => {
             await expect(page.getByTestId('mod-access-panel')).toContainText(enUS.accessPanel.signedInAs)

             await page.getByTestId('access-page-link-moderation-facilities').click()
             await expect(page.getByRole('link', { name: new RegExp(enUS.modDashboardTopbar.addFacility, 'i') })).toBeVisible()

             await page.getByTestId('access-page-link-moderation-healthcare-professionals').click()
             await expect(page.getByRole('link', { name: new RegExp(enUS.modDashboardTopbar.addHealthcareProfessional, 'i') }))
                 .toBeVisible()

             await page.getByTestId('access-page-link-moderation-submissions').click()
             await expect(submissionStatusChip(page)).toBeVisible()
         })

    test('shows scope link for read:submissions when granted', async ({ page }) => {
        await expect(page.getByTestId('access-page-link-moderation-submissions')).toBeVisible({ timeout: 30_000 })
    })

    test('shows the submission queues New, Under review, Approved, Declined, and User feedback',
         async ({ page }) => {
             // Every queue is listed. Only New is ticked until a moderator adds another (#313).
             const chip = submissionStatusChip(page)
             await expect(chip).toHaveAttribute('data-active', 'false')
             await chip.click()
             const menu = page.getByTestId('mod-submission-status-filter-menu')
             for (const label of [
                 enUS.modDashboardLeftNav.new,
                 enUS.modDashboardLeftNav.forReview,
                 enUS.modDashboardLeftNav.approved,
                 enUS.modDashboardLeftNav.rejected,
                 enUS.modDashboardLeftNav.userFeedback
             ]) {
                 await expect(menu.getByRole('checkbox', { name: new RegExp(label, 'i') })).toBeVisible()
             }
             await expect(page.getByTestId('mod-submission-status-filter-option-NEW')).toBeChecked()
             await expect(page.getByTestId('mod-submission-status-filter-option-APPROVED')).not.toBeChecked()
         })
})

test.describe('Moderation dashboard on a phone', () => {
    test('scrolls the page so facilities and submissions stay reachable under the access panel',
         async ({ page }) => {
             await page.setViewportSize({ width: 390, height: 700 })
             await page.goto('/my-page?view=submissions')
             await page.waitForLoadState('domcontentloaded')
             await expect(page.getByTestId('mod-access-panel')).toBeVisible({ timeout: 30_000 })

             const shell = page.getByTestId('my-page-app')
             await expect(shell).toBeVisible()
             await expect(shell).toHaveClass(/min-h-dvh/)
             await expect(shell).toHaveClass(/md:h-dvh/)

             const search = page.getByTestId('mod-submission-search-input')
             await search.scrollIntoViewIfNeeded()
             await expect(search).toBeInViewport()

             await page.getByRole('button', { name: enUS.accessPanel.sections.moderation }).click()
             await page.getByTestId('access-page-link-moderation-facilities-mobile').click()
             await expect(page).toHaveURL(/view=facilities/)
             await search.scrollIntoViewIfNeeded()
             await expect(search).toBeInViewport()

             const pageGrowsPastViewport = await page.evaluate(() => {
                 const root = document.documentElement
                 return root.scrollHeight > window.innerHeight
             })
             expect(pageGrowsPastViewport).toBe(true)
         })
})

test.describe('Moderation work queue', () => {
    test.describe.configure({ timeout: 120_000 })

    test('opens on the New queue without a Status column', async ({ page }) => {
        await openDashboard(page, '')

        await submissionStatusChip(page).click()
        await expect(page.getByTestId('mod-submission-status-filter-option-NEW')).toBeChecked()
        await page.keyboard.press('Escape')
        // One queue says every row's status, so the column is left out.
        await expect(page.locator('thead th', { hasText: enUS.moderationTable.status })).toHaveCount(0)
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

    test('says the New queue is empty when it is', async ({ page }) => {
        await routeSubmissionLists(page, () => ({ data: { submissions: [], submissionsTotalCount: 0 } }))
        await openDashboard(page, '')

        await expect(page.getByTestId('mod-table-empty')).toContainText(enUS.modPanelSubmissionList.emptyNew)
        await expect(page.getByTestId('mod-table-clear-search')).toHaveCount(0)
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
