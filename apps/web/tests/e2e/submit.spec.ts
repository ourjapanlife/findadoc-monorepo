import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect } from '@playwright/test'
import { test } from './fixtures'
import { assertLocalApiOk, requireLocalRows, skipIfLocalApiIsDown } from './localApi'

test.describe('Submit page', () => {
    test.describe('Desktop resolution', () => {
        test.beforeEach(async ({ page }) => {
            await page.setViewportSize({ width: 1728, height: 1077 })
            await page.goto('/submit')
            /*
             * The page is prerendered, and mount clears the form. Typing before that
             * lands in HTML that Vue then resets, so wait until the form is live.
             */
            await expect(page.getByTestId('submit-form')).toHaveAttribute('data-hydrated', 'true')
            /*
             * Force the English locale so text assertions match. The hamburger menu carries a
             * second, hidden locale selector that is teleported ahead of the app root in the
             * prerendered HTML, so pick the visible one rather than the first in DOM order.
             */
            await page.locator('[data-testid="locale-selector"] select:visible').selectOption('en_US')
        })

        test('shows the desktop top nav', async ({ page }) => {
            await expect(page.getByRole('navigation').first()).toBeVisible()
        })

        test('does not show the hamburger on desktop', async ({ page }) => {
            await expect(page.getByRole('button', { name: /menu/i })).toBeHidden()
        })

        test('has the heading', async ({ page }) => {
            await expect(page.getByRole('heading', { name: enUS.submitPage.heading })).toBeVisible()
        })

        test('has the subheading', async ({ page }) => {
            await expect(page.getByText(enUS.submitPage.subheading)).toBeVisible()
        })

        test('has form fields for location, last name, first name and submit button', async ({ page }) => {
            await expect(page.getByPlaceholder(enUS.submitPage.location)).toBeVisible()
            await expect(page.getByPlaceholder(enUS.submitPage.lastName)).toBeVisible()
            await expect(page.getByPlaceholder(enUS.submitPage.firstName)).toBeVisible()
            await expect(page.getByRole('button', { name: enUS.submitPage.submitButton })).toBeVisible()
        })

        test('does not submit an incomplete form', async ({ page }) => {
            await page.getByRole('button', { name: enUS.submitPage.submitButton }).click()
            await expect(page.getByText(enUS.submitPage.submissionSuccessful)).not.toBeVisible()
        })

        test('requires a URL starting with https://', async ({ page }) => {
            const urlInput = page.getByPlaceholder(enUS.submitPage.location)
            await urlInput.fill('http://example.com')
            await urlInput.blur()
            await expect(page.getByText(enUS.submitPage.googleMapsValidation)).toBeVisible()
        })

        test('shows no validation errors before the user interacts', async ({ page }) => {
            await expect(page.getByText(enUS.submitPage.spokenLanguageValidation)).toBeHidden()
        })

        test('requires a language besides Japanese', async ({ page }) => {
            await page.getByRole('button', { name: enUS.submitPage.submitButton }).click()
            await expect(page.getByText(enUS.submitPage.spokenLanguageValidation)).toBeVisible()
            await page.getByTestId('submit-add-language').selectOption('en_US')
            await expect(page.getByText(enUS.submitPage.spokenLanguageValidation)).toBeHidden()
            await expect(page.getByTestId('submit-language-ja')).toBeVisible()
        })

        test('asks for one of our clinics or a maps link', async ({ page }) => {
            await page.getByRole('button', { name: enUS.submitPage.submitButton }).click()
            await expect(page.getByTestId('submit-facility-error')).toHaveText(enUS.submitPage.facilityValidation)
            await page.getByPlaceholder(enUS.submitPage.location).fill('https://www.google.com/maps/place/Hoshi+Hospital')
            await expect(page.getByTestId('submit-facility-error')).toBeHidden()
        })

        test('points to the maps link when the clinic is not listed', async ({ page }) => {
            await page.getByTestId('submit-input-facility').fill('No such clinic zzqx')
            await expect(page.getByTestId('submit-facility-no-match')).toHaveText(enUS.submitPage.facilityNoMatch)
            await expect(page.getByTestId('submit-input-googlemaps')).toBeVisible()
        })

        test('suggests a clinic from the directory and adds the doctor there', async ({ page, request }) => {
            let facility: { id: string, nameEn: string } | undefined
            try {
                const response = await request.post('http://127.0.0.1:4000', {
                    data: { query: 'query { facilities(filters: { limit: 1 }) { id nameEn } }' }
                })
                const json = await response.json() as {
                    data?: { facilities?: { id: string, nameEn: string }[] }
                    errors?: unknown[]
                }
                assertLocalApiOk(json)
                facility = requireLocalRows(json.data?.facilities, 'local API returned no facilities')[0]
            } catch (error) {
                skipIfLocalApiIsDown(error)
                return
            }
            if (!facility?.nameEn) {
                return
            }

            await page.getByTestId('submit-input-facility').fill(facility.nameEn)
            await page.getByTestId(`submit-facility-option-${facility.id}`).click()
            await expect(page.getByTestId('submit-facility-selected')).toContainText(facility.nameEn)
            await expect(page.getByTestId('submit-input-googlemaps')).toBeHidden()
            await page.getByTestId('submit-facility-clear').click()
            await expect(page.getByTestId('submit-input-facility')).toBeVisible()
        })

        test('shows a summary once the maps link is valid', async ({ page }) => {
            const urlInput = page.getByPlaceholder(enUS.submitPage.location)
            await urlInput.fill('https://www.google.com/maps/place/Shibuya+Clinic')
            await urlInput.blur()
            await expect(page.getByTestId('submit-preview')).toBeVisible()
            await expect(page.getByTestId('submit-preview')).toContainText('Shibuya Clinic')
            await expect(page.getByTestId('submit-preview')).toContainText('日本語')
        })

        test('names an online-only clinic by its website instead of a maps link', async ({ page }) => {
            await page.getByTestId('submit-online-only').check()
            await expect(page.getByTestId('submit-input-googlemaps')).toBeHidden()
            await page.getByRole('button', { name: enUS.submitPage.submitButton }).click()
            await expect(page.getByTestId('submit-facility-error')).toBeHidden()
            await expect(page.getByTestId('submit-online-website-error'))
                .toHaveText(enUS.submitPage.onlineWebsiteValidation)
            await expect(page.getByTestId('submit-online-in-japan-error'))
                .toHaveText(enUS.submitPage.onlineInJapanValidation)

            // Plain http is the case: an online clinic's website must be https.
            await page.getByTestId('submit-input-online-website').fill('http://online-clinic.example.jp')
            await expect(page.getByTestId('submit-online-website-error')).toBeVisible()
            await page.getByTestId('submit-input-online-website').fill('https://online-clinic.example.jp')
            await expect(page.getByTestId('submit-online-website-error')).toBeHidden()
            await page.getByTestId('submit-online-in-japan').check()
            await expect(page.getByTestId('submit-online-in-japan-error')).toBeHidden()
            await expect(page.getByTestId('submit-preview-online-website'))
                .toHaveAttribute('href', 'https://online-clinic.example.jp')
        })
    })

    test.describe('Portrait mode', () => {
        test.beforeEach(async ({ page }) => {
            await page.setViewportSize({ width: 320, height: 568 })
            await page.goto('/submit')
        })

        test('shows the hamburger', async ({ page }) => {
            await expect(page.getByRole('button', { name: /menu/i })).toBeVisible()
        })
    })
})
