import { expect } from '@playwright/test'
import { test } from './fixtures'
import { showOnlySubmissionQueue } from './moderationFilters'

/*
 * An approved submission is read-only: the API refuses any change, so the page offers no edit,
 * update, approve, or decline. It links to the clinic and doctor that approval published instead.
 * The seed's approved listings are linked to both.
 */

test.describe('Moderation approved submission', () => {
    test.describe.configure({ timeout: 120_000 })

    test('opens read-only, with links to the published clinic and doctor', async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/my-page?view=submissions')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('mod-submission-status-filter')).toBeVisible({ timeout: 30_000 })
        await showOnlySubmissionQueue(page, 'APPROVED')

        const firstSubmission = page.locator('[data-testid^="mod-submission-list-item-"]').first()
        await expect(firstSubmission).toBeVisible({ timeout: 30_000 })
        await firstSubmission.click()

        await expect(page.getByTestId('mod-approved-submission-notice')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('mod-form-mode-toggle')).toHaveCount(0)
        await expect(page.getByTestId('submission-topNav-update')).toHaveCount(0)
        await expect(page.getByTestId('mod-edit-submission-approve-button')).toHaveCount(0)
        await expect(page.getByTestId('mod-edit-submission-reject-button')).toHaveCount(0)
        // The published records match the listing itself, so it offers no duplicates to use.
        await expect(page.getByTestId('mod-possible-duplicates-clinic')).toHaveCount(0)
        await expect(page.getByTestId('mod-possible-duplicates-doctor')).toHaveCount(0)
        await expect(page.getByTestId('mod-use-existing-facility')).toHaveCount(0)

        await expect(page.getByTestId('mod-approved-submission-facility'))
            .toHaveAttribute('href', /\/my-page\/edit-facility\/[0-9a-f-]+$/)
        await expect(page.getByTestId('mod-approved-submission-professional'))
            .toHaveAttribute('href', /\/my-page\/edit-healthcare-professional\/[0-9a-f-]+$/)
    })
})
