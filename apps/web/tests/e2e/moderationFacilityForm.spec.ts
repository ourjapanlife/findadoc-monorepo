import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type Page, type Route } from '@playwright/test'
import { test } from './fixtures'
import { graphqlOperation } from './graphqlRequest'

/*
 * The facility form in the order a moderator enters a clinic: physical or online first, then the
 * Maps link, names, address, pin, contact, and the clinic's professionals.
 */

const text = enUS.modFacilitySection
const MAPS_URL = 'https://www.google.com/maps/place/Playwright+Fill+Clinic/@35.6586,139.7454,17z'

function isApiRequest(url: URL): boolean {
    return (url.hostname === '127.0.0.1' && url.port === '4000')
      || (url.hostname === 'localhost' && url.port === '4000')
}

/** Answers the Maps preview with a fixed place, so the test does not depend on Google. */
async function mockMapsPreview(page: Page) {
    await page.route(isApiRequest, async (route: Route) => {
        const operation = graphqlOperation(route.request())
        if (!operation?.query.includes('mapsPlacePreview')) {
            await route.continue()
            return
        }
        const japanese = operation.variables?.languageCode === 'ja'
        await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
                data: {
                    mapsPlacePreview: {
                        placeId: 'ChIJFakePlaywrightFill',
                        name: japanese ? 'プレイライト歯科' : 'Playwright Fill Clinic',
                        address: null,
                        category: null,
                        postalCode: '105-0011',
                        prefecture: japanese ? '東京都' : 'Tokyo',
                        city: japanese ? '港区' : 'Minato City',
                        street: japanese ? '東京都港区芝公園1-2-3' : '1-2-3 Shibakoen, Minato City, Japan',
                        latitude: 35.6586,
                        longitude: 139.7454
                    }
                }
            })
        })
    })
}

function field(page: Page, testId: string) {
    return page.getByTestId(testId).locator('input')
}

test.describe('Moderation facility form', () => {
    test.describe.configure({ timeout: 120_000 })

    test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: 1728, height: 1077 })
    })

    test.describe('create', () => {
        test.beforeEach(async ({ page }) => {
            await page.goto('/my-page/create-facility')
            await page.waitForLoadState('domcontentloaded')
            await expect(page.getByTestId('mod-facility-location-kind')).toBeVisible({ timeout: 30_000 })
        })

        test('starts with physical or online, and online only hides the address and pin', async ({ page }) => {
            const kind = page.getByTestId('mod-facility-location-kind')
            const kindComesFirst = await page.evaluate(() => {
                const location = document.querySelector('[data-testid="mod-facility-location-kind"]')
                const name = document.querySelector('[data-testid="mod-facility-section-nameEn"]')
                return Boolean(location && name
                  && location.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING)
            })
            expect(kindComesFirst).toBe(true)
            await expect(page.getByTestId('mod-facility-location-in-person')).toBeChecked()
            await expect(page.getByTestId('mod-facility-section-postalCode')).toBeVisible()

            await kind.locator('label', { hasText: text.locationOnline }).click()

            await expect(page.getByTestId('mod-facility-section-online')).toBeChecked()
            await expect(page.getByTestId('mod-facility-section-google-maps')).toHaveCount(0)
            await expect(page.getByTestId('mod-facility-section-postalCode')).toHaveCount(0)
            await expect(page.getByTestId('mod-facility-section-mapLatitude')).toHaveCount(0)
            await expect(page.getByTestId('mod-facility-section-phone')).toBeVisible()

            await kind.locator('label', { hasText: text.locationInPerson }).click()

            await expect(page.getByTestId('mod-facility-section-postalCode')).toBeVisible()
            await expect(page.getByTestId('mod-facility-section-google-maps')).toBeVisible()
        })

        test('picks a city from the chosen prefecture, and a new prefecture clears it', async ({ page }) => {
            const city = page.getByTestId('mod-facility-section-city')
            const hint = page.getByTestId('mod-facility-section-city-hint')
            await expect(page.getByText(text.labelFacilityCity, { exact: true })).toBeVisible()
            await expect(city).toBeDisabled()
            await expect(hint).toHaveText(text.cityChoosePrefectureFirst)

            await page.getByTestId('mod-facility-section-prefecture').selectOption('Tokyo')
            await expect(city).toBeEnabled()
            await expect(hint).toHaveText(text.cityWardHint)

            await city.fill('minato')
            await page.getByTestId('mod-facility-section-city-option').filter({ hasText: '港区' }).click()
            await expect(city).toHaveValue('Minato · 港区')
            await expect(city).toHaveAttribute('data-city-id', /.+/)

            await page.getByTestId('mod-facility-section-prefecture').selectOption('Osaka')
            await expect(city).toHaveValue('')
            await expect(city).not.toHaveAttribute('data-city-id', /.+/)
        })

        test('Fill from Maps names and highlights the fields it filled, and keeps typed ones', async ({ page }) => {
            await mockMapsPreview(page)
            await field(page, 'mod-facility-section-nameJa').fill('手入力の名前')
            await field(page, 'mod-facility-section-google-maps').fill(MAPS_URL)

            await page.getByTestId('mod-fill-from-maps').click()

            const status = page.getByTestId('mod-fill-from-maps-status')
            await expect(status).toContainText(text.labelFacilityNameEn)
            await expect(status).toContainText(text.mapPinHeading)
            await expect(status).not.toContainText(text.labelFacilityNameJa)

            const nameEn = page.getByTestId('mod-facility-section-nameEn')
            await expect(nameEn.locator('input')).toHaveValue('Playwright Fill Clinic')
            await expect(nameEn).toHaveAttribute('data-filled-from-maps', 'true')
            await expect(field(page, 'mod-facility-section-nameJa')).toHaveValue('手入力の名前')
            await expect(page.getByTestId('mod-facility-section-nameJa')).not.toHaveAttribute('data-filled-from-maps')

            await expect(page.getByTestId('mod-facility-section-prefecture')).toHaveValue('Tokyo')
            await expect(page.getByTestId('mod-facility-section-city')).toHaveValue('Minato · 港区')
            await expect(field(page, 'mod-facility-section-addressLine1En')).toHaveValue('1-2-3 Shibakoen')
            await expect(field(page, 'mod-facility-section-addressLine1Ja')).toHaveValue('芝公園1-2-3')
            await expect(field(page, 'mod-facility-section-mapLatitude')).toHaveValue('35.6586')
            await expect(page.getByTestId('mod-facility-section-mapLatitude'))
                .toHaveAttribute('data-filled-from-maps', 'true')

            // An edit makes the value the moderator's own, so it is no longer marked as filled.
            await nameEn.locator('input').fill('Playwright Fill Clinic Tokyo')
            await expect(nameEn).not.toHaveAttribute('data-filled-from-maps')
        })

        test('links a professional as New and drops it with ×', async ({ page }) => {
            const rows = page.getByTestId('mod-facility-professional-row')
            await expect(page.getByTestId('mod-facility-professionals-empty')).toHaveText(text.professionalsEmpty)

            await page.getByTestId('mod-facility-section-doctor-search').locator('input').click()
            await page.getByTestId('mod-search-bar-search-result').first().click()
            await page.keyboard.press('Escape')

            await expect(rows).toHaveCount(1)
            await expect(rows.first()).toHaveAttribute('data-state', 'added')
            await expect(rows.first().getByTestId('mod-facility-professional-new')).toHaveText(text.professionalNew)

            await rows.first().getByTestId('mod-facility-professional-remove').click()
            await expect(rows).toHaveCount(0)
            await expect(page.getByTestId('mod-facility-professionals-empty')).toBeVisible()
        })
    })

    test('edit: removing a saved professional strikes it through until Undo', async ({ page }) => {
        await page.goto('/my-page?view=facilities')
        await page.waitForLoadState('domcontentloaded')
        const firstFacility = page.locator('[data-testid^="mod-facility-list-item-"]').first()
        await expect(firstFacility).toBeVisible({ timeout: 30_000 })
        await firstFacility.click()
        await expect(page.getByRole('group', { name: text.professionalsHeading })).toBeVisible({ timeout: 30_000 })
        await page.getByTestId('mod-form-mode-edit').click()

        // Every seeded facility has a professional.
        const linked = page.locator('[data-testid="mod-facility-professional-row"][data-state="linked"]').first()
        await expect(linked).toBeVisible()
        const id = await linked.getAttribute('data-professional-id')
        expect(id).not.toBeNull()
        const row = page.locator(`[data-testid="mod-facility-professional-row"][data-professional-id="${id}"]`)

        await row.getByTestId('mod-facility-professional-remove').click()
        await expect(row).toHaveAttribute('data-state', 'removing')

        await row.getByTestId('mod-facility-professional-undo').click()
        await expect(row).toHaveAttribute('data-state', 'linked')
    })
})
