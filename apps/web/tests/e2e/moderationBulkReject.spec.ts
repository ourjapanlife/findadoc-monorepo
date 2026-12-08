import sharedEnUS from '@findadoc/web-base/i18n/locales/en.json' with { type: 'json' }
import { expect } from '@playwright/test'
import { test } from './fixtures'
import { showOnlySubmissionQueue } from './moderationFilters'

/*
 * Bulk selection on the submissions list only declines (#138, #270). Approval is never bulk, and
 * Reject asks first with the count. These tests cancel, so the seeded submissions stay as they are.
 */

const rowCheckboxes = '[data-testid^="mod-table-select-"]:not([data-testid="mod-table-select-page"])'

test.describe('Moderation bulk reject', () => {
    test.describe.configure({ timeout: 120_000 })

    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/my-page?view=submissions')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('mod-submission-status-filter')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('mod-submission-list-item-1')).toBeVisible({ timeout: 30_000 })
    })

    test('asks with the count before rejecting, and Cancel keeps the selection', async ({ page }) => {
        const firstRow = page.locator(rowCheckboxes).first()
        await firstRow.check()

        await expect(page.getByTestId('mod-bulk-approve')).toHaveCount(0)
        await page.getByTestId('mod-bulk-reject').click()

        const dialog = page.getByTestId('confirmation-modal')
        await expect(dialog).toBeVisible()
        await expect(dialog).toContainText('Reject 1 selected submission?')
        await dialog.getByRole('button', { name: sharedEnUS.common.cancel }).click()

        await expect(dialog).toBeHidden()
        await expect(firstRow).toBeChecked()
    })

    test('offers no selection on the Rejected queue', async ({ page }) => {
        await showOnlySubmissionQueue(page, 'REJECTED')
        await expect(page.getByTestId('mod-submission-list-item-1')).toBeVisible({ timeout: 30_000 })

        await expect(page.getByTestId('mod-table-select-page')).toHaveCount(0)
        await expect(page.locator(rowCheckboxes)).toHaveCount(0)
    })
})
