import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect } from '@playwright/test'
import { test } from './fixtures'

test.describe('Moderation form errors', () => {
    test.describe.configure({ timeout: 120_000 })

    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
        await page.goto('/my-page/create-facility')
        await page.waitForLoadState('domcontentloaded')
        await expect(page.getByTestId('mod-facility-section-nameEn')).toBeVisible({ timeout: 30_000 })
    })

    test('a failed create lists the missing fields, focuses the first, keeps typed values', async ({ page }) => {
        await expect(page.getByTestId('mod-form-required-legend')).toHaveText(enUS.modForm.requiredLegend)

        const nameEn = page.getByTestId('mod-facility-section-nameEn').locator('input')
        await nameEn.fill('Kept after a failed create')

        await page.getByTestId('mod-create-facility-hp-topbar-create').click()

        const summary = page.getByTestId('mod-form-error-summary')
        await expect(summary).toContainText(enUS.modForm.errorSummaryHeading)
        const links = summary.getByTestId('mod-form-error-summary-link')
        // The form starts with the location source, so the Maps link is the first missing field.
        await expect(links.first()).toHaveText(enUS.modFacilitySection.labelFacilityGoogleMapsUrl)
        await expect(summary).toContainText(enUS.modFacilitySection.labelFacilityNameJa)
        await expect(summary).toContainText(enUS.modFacilitySection.labelFacilityPhoneNumber)
        await expect(summary).toContainText(enUS.modFacilitySection.labelFacilityPostalCode)
        await expect(summary).toContainText(enUS.modFacilitySection.labelFacilityGoogleMapsUrl)
        await expect(summary).not.toContainText(enUS.modFacilitySection.labelFacilityNameEn)

        await expect(page.getByTestId('mod-facility-section-google-maps').locator('input')).toBeFocused()
        const nameJa = page.getByTestId('mod-facility-section-nameJa').locator('input')
        await expect(nameJa).toHaveAttribute('aria-invalid', 'true')
        const errorId = await nameJa.getAttribute('aria-describedby')
        expect(errorId).not.toBeNull()
        await expect(page.locator(`[id="${errorId}"]`))
            .toHaveText(enUS.modInputField.required)
        // The summary and the focused field say what to fix, so no error toast repeats it.
        await expect(page.getByText(enUS.serverErrorMessages.facilityFieldsIncomplete, { exact: true })).toHaveCount(0)

        await expect(nameEn).toHaveValue('Kept after a failed create')
        await expect(nameEn).not.toHaveAttribute('aria-invalid', 'true')
    })

    test('a summary link moves focus to its field, and fixing a field takes it off the list', async ({ page }) => {
        await page.getByTestId('mod-create-facility-hp-topbar-create').click()

        const summary = page.getByTestId('mod-form-error-summary')
        await summary.getByTestId('mod-form-error-summary-link')
            .filter({ hasText: enUS.modFacilitySection.labelFacilityPhoneNumber })
            .click()
        const phone = page.getByTestId('mod-facility-section-phone').locator('input')
        await expect(phone).toBeFocused()
        await expect(phone).toHaveAttribute('type', 'tel')

        await phone.fill('03-1234-5678')
        await expect(phone).not.toHaveAttribute('aria-invalid', 'true')
        await expect(summary).not.toContainText(enUS.modFacilitySection.labelFacilityPhoneNumber)
    })
})
