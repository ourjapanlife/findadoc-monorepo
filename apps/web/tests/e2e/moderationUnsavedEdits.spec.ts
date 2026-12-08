import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import sharedEnUS from '@findadoc/web-base/i18n/locales/en.json' with { type: 'json' }
import { expect, type Page } from '@playwright/test'
import { moderationSuccessToastPattern, test } from './fixtures'
import { showOnlySubmissionQueue, submissionStatusChip } from './moderationFilters'

// A well-formed id that no seeded record has.
const MISSING_ID = '00000000-0000-4000-8000-00000000dead'

async function openFirstSubmission(page: Page) {
    await page.getByTestId('access-page-link-moderation-submissions').click()
    await showOnlySubmissionQueue(page, 'FOR_REVIEW')
    const firstSubmission = page.locator('[data-testid^="mod-submission-list-item-"]').first()
    await expect(firstSubmission).toBeVisible({ timeout: 30_000 })
    await firstSubmission.click()
    await expect(page).toHaveURL(/\/my-page\/edit-submission\//)
    await expect(facilityNameInput(page)).toBeVisible()
    await expect(page.getByTestId('submission-topNav-update')).toBeEnabled()
}

function facilityNameInput(page: Page) {
    return page.getByPlaceholder(enUS.modFacilitySection.placeholderTextFacilityNameEn)
}

async function switchToEdit(page: Page) {
    await page.getByTestId('mod-form-mode-edit').click()
    await expect(facilityNameInput(page)).toBeEditable()
}

test.describe('Moderation keeps moderator edits', () => {
    test.describe.configure({ mode: 'serial', timeout: 120_000 })
    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/my-page?view=submissions')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('access-page-link-moderation-submissions')).toBeVisible({ timeout: 30_000 })
        await expect(submissionStatusChip(page)).toBeVisible()
    })

    test('Back is quiet after a clean load of a submission', async ({ page }) => {
        await openFirstSubmission(page)

        await page.getByTestId('mod-edit-submission-back-to-dashboard').click()

        await expect(page).toHaveURL(/\/my-page\?view=submissions/)
        await expect(page.getByTestId('confirmation-modal')).toBeHidden()
    })

    test('Back asks before leaving a submission with unsaved edits', async ({ page }) => {
        await openFirstSubmission(page)
        await switchToEdit(page)
        await facilityNameInput(page).fill(`Unsaved ${Date.now()}`)

        await page.getByTestId('mod-edit-submission-back-to-dashboard').click()

        await expect(page.getByTestId('confirmation-modal')).toBeVisible()
        await expect(page).toHaveURL(/\/my-page\/edit-submission\//)
    })

    test('typing in the facility search keeps what the moderator typed', async ({ page }) => {
        await openFirstSubmission(page)
        await switchToEdit(page)
        const typedName = `Typed before search ${Date.now()}`
        await facilityNameInput(page).fill(typedName)

        await page.locator('#mod-edit-submission-form-facilities').fill('clinic')

        await expect(facilityNameInput(page)).toHaveValue(typedName)
    })

    test('linking a clinic asks first when new-clinic details were typed', async ({ page }) => {
        await openFirstSubmission(page)
        await switchToEdit(page)
        const typedName = `Typed before linking ${Date.now()}`
        await facilityNameInput(page).fill(typedName)

        await page.locator('#mod-edit-submission-form-facilities').focus()
        await page.getByTestId('mod-search-bar-search-result').first().click()

        const dialog = page.getByTestId('confirmation-modal')
        await expect(dialog).toBeVisible()
        await expect(dialog).toContainText(enUS.modSubmissionForm.confirmLinkFacilityTitle)
        await dialog.getByRole('button', { name: sharedEnUS.common.cancel }).click()
        await expect(dialog).toBeHidden()
        await expect(facilityNameInput(page)).toHaveValue(typedName)
        await expect(page.getByTestId('mod-submission-linked-facility-note')).toHaveCount(0)
    })

    test('a reloaded submission shows what was saved, and Back stays quiet after Update', async ({ page }) => {
        await openFirstSubmission(page)
        await switchToEdit(page)
        const savedName = `Saved before reload ${Date.now()}`
        await facilityNameInput(page).fill(savedName)

        await page.getByTestId('submission-topNav-update').click()
        const toastPattern = moderationSuccessToastPattern(
            enUS.modSubmissionForm.successMessageUpdated,
            'modSubmissionForm.successMessageUpdated'
        )
        await expect(page.locator('li[data-status="success"]').filter({ hasText: toastPattern })).toBeVisible()

        await page.reload()
        await expect(facilityNameInput(page)).toHaveValue(savedName, { timeout: 30_000 })
        await expect(page.getByTestId('submission-topNav-update')).toBeEnabled()

        await page.getByTestId('mod-edit-submission-back-to-dashboard').click()
        await expect(page).toHaveURL(/\/my-page\?view=submissions/)
        await expect(page.getByTestId('confirmation-modal')).toBeHidden()
    })

    test('a submission that does not exist shows not found and cannot be saved', async ({ page }) => {
        await page.goto(`/my-page/edit-submission/${MISSING_ID}`)

        await expect(page.getByTestId('mod-record-not-found')).toBeVisible({ timeout: 30_000 })
        await expect(facilityNameInput(page)).toHaveCount(0)
        await expect(page.getByTestId('submission-topNav-update')).toBeDisabled()
        await expect(page.getByTestId('mod-edit-submission-approve-button')).toBeDisabled()
    })

    test('a reloaded facility shows the saved record and nothing to update', async ({ page }) => {
        await page.getByTestId('access-page-link-moderation-facilities').click()
        const firstFacility = page.locator('[data-testid^="mod-facility-list-item-"]').first()
        await expect(firstFacility).toBeVisible({ timeout: 30_000 })
        await firstFacility.click()
        await expect(page).toHaveURL(/\/my-page\/edit-facility\//)
        const nameEn = page.getByTestId('mod-facility-section-nameEn').locator('input')
        await expect(nameEn).not.toHaveValue('')
        const savedName = await nameEn.inputValue()

        await page.reload()

        await expect(nameEn).toHaveValue(savedName, { timeout: 30_000 })
        await expect(page.getByTestId('mod-edit-facility-hp-topbar-update')).toBeDisabled()
        await page.getByTestId('mod-edit-facility-hp-topbar-back').click()
        await expect(page).toHaveURL(/\/my-page\?view=facilities/)
        await expect(page.getByTestId('confirmation-modal')).toBeHidden()
    })

    test('a facility that does not exist shows not found and cannot be changed', async ({ page }) => {
        await page.goto(`/my-page/edit-facility/${MISSING_ID}`)

        await expect(page.getByTestId('mod-record-not-found')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('mod-edit-facility-hp-topbar-update')).toBeDisabled()
        await expect(page.getByTestId('mod-edit-facility-hp-topbar-archive')).toBeDisabled()
    })
})
