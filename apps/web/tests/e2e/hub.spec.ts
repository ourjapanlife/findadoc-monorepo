import { cityHubPath, prefectureHubPath } from '../../utils/hubPath'
import { facilitySelection } from '@findadoc/web-base/utils/graphqlSelection'
import { expect } from '@playwright/test'
import { test } from './fixtures'
import { jsonLdBlocks } from './jsonLd'
import { assertLocalApiOk, requireLocalRows, skipIfLocalApiIsDown } from './localApi'

test.describe('Geography hub pages', () => {
    test('an unknown prefecture is a real HTTP 404, not an SPA 200', async ({ request }) => {
        const response = await request.get('/not-a-real-prefecture-xyz')

        expect(response.status()).toBe(404)
    })

    test('renders seeded prefecture and city hubs when the local API is up', async ({ page, request }) => {
        let facility: {
            id: string
            nameEn: string
            contact?: { address?: { cityEn?: string, prefectureEn?: string } }
        } | undefined

        try {
            const response = await request.post('http://127.0.0.1:4000', {
                data: {
                    query: `query {
                        facilities(filters: { limit: 50 }) {
                            ${facilitySelection}
                        }
                    }`
                }
            })
            const json = await response.json() as {
                data?: { facilities?: typeof facility[] }
                errors?: unknown[]
            }
            assertLocalApiOk(json)
            const facilities = requireLocalRows(json.data?.facilities, 'local API returned no facilities')
            const located = facilities.filter(row => (
                Boolean(row?.contact?.address?.prefectureEn)
                && Boolean(row?.contact?.address?.cityEn)
            ))
            const cityKey = (row: typeof facility) => `${row?.contact?.address?.prefectureEn}/${row?.contact?.address?.cityEn}`
            // The prefecture page lists only cities with enough clinics to be indexed. The seed has one.
            facility = located.find(row => located.filter(other => cityKey(other) === cityKey(row)).length >= 2)
        } catch (error) {
            skipIfLocalApiIsDown(error)
            return
        }

        const prefectureEn = facility?.contact?.address?.prefectureEn
        const cityEn = facility?.contact?.address?.cityEn
        const prefecturePath = prefectureHubPath(prefectureEn)
        const cityPath = cityHubPath(prefectureEn, cityEn)

        if (!facility?.id || !prefecturePath || !cityPath) {
            requireLocalRows([], 'local API returned no city with two located facilities')
            return
        }

        await page.goto(prefecturePath)
        await expect(page.getByTestId('hub-prefecture-page')).toBeVisible()
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
        await expect(page.getByTestId('breadcrumbs').getByRole('link').first()).toHaveAttribute('href', '/')
        const prefectureBlocks = await jsonLdBlocks(page)
        const prefectureCrumbs = prefectureBlocks.find(block => block['@type'] === 'BreadcrumbList')
        expect(Array.isArray(prefectureCrumbs?.itemListElement)).toBe(true)
        await expect(page.getByTestId('hub-city-list').getByRole('link').first()).toBeVisible()
        await expect(page.getByTestId('search-result-card').filter({ hasText: facility.nameEn })).toBeVisible()

        await page.goto(cityPath)
        await expect(page.getByTestId('hub-city-page')).toBeVisible()
        await expect(page.getByTestId('breadcrumbs').locator(`a[href="${prefecturePath}"]`)).toBeVisible()
        const cityBlocks = await jsonLdBlocks(page)
        expect(cityBlocks.some(block => block['@type'] === 'BreadcrumbList')).toBe(true)
        await expect(page.getByTestId('search-result-card').filter({ hasText: facility.nameEn })).toBeVisible()
        await expect(page.locator('link[rel="alternate"][hreflang]').first()).toBeAttached()
    })

    test('a city hub with one clinic is noindex and has no hreflang alternates', async ({ page, request }) => {
        let cityPath: string | undefined

        try {
            const response = await request.post('http://127.0.0.1:4000', {
                data: {
                    query: `query {
                        facilities(filters: { limit: 100 }) {
                            ${facilitySelection}
                        }
                    }`
                }
            })
            const json = await response.json() as {
                data?: { facilities?: Array<{ contact?: { address?: { cityEn?: string, prefectureEn?: string } } }> }
                errors?: unknown[]
            }
            assertLocalApiOk(json)
            const facilities = requireLocalRows(json.data?.facilities, 'local API returned no facilities')
            const paths = facilities.flatMap(row => {
                const path = cityHubPath(row.contact?.address?.prefectureEn, row.contact?.address?.cityEn)
                return path ? [path] : []
            })
            cityPath = paths.find(path => paths.filter(other => other === path).length === 1)
        } catch (error) {
            skipIfLocalApiIsDown(error)
            return
        }

        if (!cityPath) {
            requireLocalRows([], 'local API returned no city with exactly one located facility')
            return
        }

        await page.goto(cityPath)
        await expect(page.getByTestId('hub-city-page')).toBeVisible()
        await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1)
        await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0)
    })
})
