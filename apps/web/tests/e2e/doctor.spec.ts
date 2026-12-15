import { professionalDocumentTitle, professionalPath } from '../../utils/doctorPath'
import { professionalSelection } from '@findadoc/web-base/utils/graphqlSelection'
import { formatPageTitle } from '@findadoc/web-base/utils/site'
import type { HealthcareProfessional } from '@findadoc/graphql'
import { expect } from '@playwright/test'
import { test } from './fixtures'
import { jsonLdBlocks } from './jsonLd'
import { assertLocalApiOk, requireLocalRows, skipIfLocalApiIsDown } from './localApi'

type SeededProfessional = Pick<HealthcareProfessional, 'id' | 'names' | 'facilityIds'>

const UNKNOWN_DOCTOR_PATH
    = '/doctor/missing--00000000-0000-4000-8000-000000000001'

test.describe('Professional pages', () => {
    test('an unknown id is a real HTTP 404, not an SPA 200', async ({ request }) => {
        const response = await request.get(UNKNOWN_DOCTOR_PATH)

        expect(response.status()).toBe(404)
    })

    test('renders a seeded professional when the local API is up', async ({ page, request }) => {
        let professional: SeededProfessional | undefined

        try {
            const response = await request.post('http://127.0.0.1:4000', {
                data: {
                    // middleName is part of the public slug. Omitting it requests a path that was never generated.
                    query: `query {
                        healthcareProfessionals(filters: { limit: 1 }) {
                            ${professionalSelection}
                        }
                    }`
                }
            })
            const json = await response.json() as {
                data?: { healthcareProfessionals?: SeededProfessional[] }
                errors?: unknown[]
            }
            assertLocalApiOk(json)
            professional = requireLocalRows(
                json.data?.healthcareProfessionals,
                'local API returned no professionals'
            )[0]
        } catch (error) {
            skipIfLocalApiIsDown(error)
            return
        }

        expect(professional?.id).toBeTruthy()
        if (!professional?.id) {
            return
        }

        // The title names the first clinic's city, so read that city from the clinic's own record.
        let clinicCity = ''
        const firstClinicId = professional.facilityIds[0]
        if (firstClinicId !== undefined) {
            const clinicResponse = await request.post('http://127.0.0.1:4000', {
                data: {
                    query: 'query ($id: ID!) { facility(id: $id) { contact { address { cityEn cityJa } } } }',
                    variables: { id: firstClinicId }
                }
            })
            const clinicJson = await clinicResponse.json() as {
                data?: { facility?: { contact?: { address?: { cityEn?: string | null, cityJa?: string | null } } } }
                errors?: unknown[]
            }
            assertLocalApiOk(clinicJson)
            const address = clinicJson.data?.facility?.contact?.address
            clinicCity = address?.cityEn || address?.cityJa || ''
        }

        const path = professionalPath(professional)

        await page.goto(path)

        await expect(page.getByTestId('doctor-page')).toBeVisible()
        const heading = page.getByRole('heading', { level: 1 })
        await expect(heading).toBeVisible()
        const headingText = (await heading.innerText()).trim()
        // The title is the name, then the first clinic's city when there is room.
        await expect(page).toHaveTitle(new RegExp(`^${headingText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
        expect(await page.title()).toBe(formatPageTitle(professionalDocumentTitle(headingText, clinicCity)))
        await expect(page.getByTestId('doctor-back-to-search')).toBeVisible()
        await expect(page.getByTestId('breadcrumbs')).toBeVisible()

        const blocks = await jsonLdBlocks(page)
        const physician = blocks.find(block => {
            const type = block['@type']
            return type === 'IndividualPhysician' || (Array.isArray(type) && type.includes('IndividualPhysician'))
        })
        expect(physician?.name).toBe(headingText)
        const crumbs = blocks.find(block => block['@type'] === 'BreadcrumbList')
        expect(Array.isArray(crumbs?.itemListElement)).toBe(true)
    })
})
