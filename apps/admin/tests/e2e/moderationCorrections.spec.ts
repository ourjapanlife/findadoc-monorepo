import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { test } from './fixtures'
import { showOnlySubmissionQueue } from './moderationFilters'

/*
 * A moderator reviews visitor corrections from the User feedback queue. The seed holds two
 * pending corrections on Minato clinics: Wrong languages, and Wrong phone or website with Other.
 * Chromium only: both tests decide a seeded correction, and the next browser would find it gone.
 */

const LOCAL_API = 'http://127.0.0.1:4000'

type FacilityLanguages = { supportedLanguages: string[], contact: { phone: string } | null }

async function facilityFromApi(request: APIRequestContext, id: string): Promise<FacilityLanguages> {
    const response = await request.post(LOCAL_API, {
        data: {
            query: 'query Facility($id: ID!) { facility(id: $id) { supportedLanguages contact { phone } } }',
            variables: { id }
        }
    })
    const json = await response.json() as { data?: { facility?: FacilityLanguages | null } }
    const facility = json.data?.facility
    if (!facility) {
        throw new Error('local API returned no facility')
    }
    return facility
}

async function openFeedbackQueue(page: Page) {
    await showOnlySubmissionQueue(page, 'USER_FEEDBACK')
}

async function facilityIdOnReview(page: Page): Promise<string> {
    const href = await page.getByTestId('mod-correction-edit-facility').getAttribute('href')
    const id = href?.split('/').pop()
    if (!id) {
        throw new Error('review screen did not link the facility')
    }
    return id
}

test.describe('Moderation user feedback', () => {
    test.describe.configure({ timeout: 120_000 })

    test.beforeEach(async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'each test decides a seeded correction once')
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/submissions')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('admin-nav-submissions')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('mod-submission-status-filter')).toBeVisible()
    })

    test('opens a listing straight from its link, as a shared link or a reload does', async ({ page }) => {
        // The review screen waits for the submission to load, so a listing opened by URL must still
        // reach its edit form when the list does not hold it.
        await showOnlySubmissionQueue(page, 'NEW')
        const href = await page.getByTestId('mod-submission-list-item-1').getAttribute('href')
        expect(href).toMatch(/^\/submissions\/[0-9a-f-]+$/)

        await page.goto(href ?? '')

        await expect(page.getByTestId('submission-form-notes')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('mod-correction-review')).toHaveCount(0)
    })

    test('starts on New and User feedback, adds queues, and Reset goes back to them', async ({ page }) => {
        const chip = page.getByTestId('mod-submission-status-filter')
        await expect(chip).toHaveAttribute('data-active', 'false')
        await expect(chip).toContainText(enUS.modSections.new)
        await expect(chip).toContainText(enUS.modSections.userFeedback)

        await chip.click()
        await page.getByTestId('mod-submission-status-filter-option-APPROVED').click()
        await expect(page.getByTestId('mod-submission-status-filter-option-NEW')).toBeChecked()
        await expect(page.getByTestId('mod-submission-status-filter-option-USER_FEEDBACK')).toBeChecked()
        await expect(page.getByTestId('mod-submission-status-filter-option-APPROVED')).toBeChecked()
        await page.keyboard.press('Escape')
        await expect(chip).toHaveAttribute('data-active', 'true')
        // Three queues are counted instead of named.
        await expect(chip).toContainText(enUS.filterChip.selected.replace('{count}', '3'))

        await chip.click()
        await page.getByTestId('mod-submission-status-filter-reset').click()
        await expect(chip).toHaveAttribute('data-active', 'false')
        await chip.click()
        await expect(page.getByTestId('mod-submission-status-filter-option-APPROVED')).not.toBeChecked()
    })

    test('keeps corrections out of bulk selection', async ({ page }) => {
        await openFeedbackQueue(page)
        await expect(page.getByTestId('mod-submission-list-item-1')).toBeVisible()

        await expect(page.getByTestId('mod-table-select-page')).toHaveCount(0)
        await expect(page.locator('[data-testid^="mod-table-select-"]')).toHaveCount(0)
    })

    test('approves a wrong-languages report and changes only the languages', async ({ page, request }) => {
        await openFeedbackQueue(page)
        await page.getByRole('link', { name: enUS.clinicCorrection.reasonWrongLanguages, exact: true }).first().click()

        await expect(page.getByTestId('mod-correction-review')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('mod-correction-reason-WRONG_LANGUAGES')).toBeVisible()
        await expect(page.getByTestId('mod-correction-change-supportedLanguages')).toBeVisible()
        await expect(page.getByTestId('mod-correction-change-phone')).toHaveCount(0)
        // A correction has nothing to save as a draft.
        await expect(page.getByTestId('submission-topNav-update')).toHaveCount(0)

        const facilityId = await facilityIdOnReview(page)
        const before = await facilityFromApi(request, facilityId)

        await page.getByTestId('mod-edit-submission-approve-button').click()
        await expect(page.getByText(enUS.modCorrectionReview.approveConfirm, { exact: true })).toBeVisible()
        await page.getByRole('button', { name: enUS.modCorrectionReview.approveConfirmButton }).click()

        await expect(page.getByText(enUS.modCorrectionReview.approved, { exact: true })).toBeVisible()
        await expect(page).not.toHaveURL(/\/edit-submission\//)

        const after = await facilityFromApi(request, facilityId)
        expect(after.supportedLanguages).not.toEqual(before.supportedLanguages)
        expect(after.contact?.phone).toBe(before.contact?.phone)
    })

    test('declines a contact report and files it under Rejected with the Feedback tag', async ({ page, request }) => {
        await openFeedbackQueue(page)
        await page.getByRole('link', { name: new RegExp(enUS.clinicCorrection.reasonWrongContact, 'i') }).first().click()

        await expect(page.getByTestId('mod-correction-review')).toBeVisible({ timeout: 30_000 })
        await expect(page.getByTestId('mod-correction-change-phone')).toBeVisible()
        await expect(page.getByTestId('mod-correction-reason-OTHER')).toBeVisible()

        const facilityId = await facilityIdOnReview(page)
        const before = await facilityFromApi(request, facilityId)

        await page.getByTestId('mod-edit-submission-reject-button').click()
        await page.getByRole('button', { name: enUS.modCorrectionReview.declineConfirmButton }).click()
        await expect(page.getByText(enUS.modCorrectionReview.declined, { exact: true })).toBeVisible()

        const after = await facilityFromApi(request, facilityId)
        expect(after.contact?.phone).toBe(before.contact?.phone)

        await showOnlySubmissionQueue(page, 'REJECTED')
        const declinedRow = page.locator('tr', {
            has: page.getByRole('link', { name: new RegExp(enUS.clinicCorrection.reasonWrongContact, 'i') })
        })
        await expect(declinedRow.getByTestId('mod-status-pill-DECLINED')).toBeVisible()
        await expect(declinedRow.getByTestId('mod-status-pill-FEEDBACK')).toBeVisible()
    })
})
