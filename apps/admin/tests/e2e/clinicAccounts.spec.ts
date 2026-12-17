import enUS from '../../i18n/locales/en.json' with { type: 'json' }
import { expect, type Page, type Route } from '@playwright/test'
import { test } from './fixtures'
import { graphqlOperation } from './graphqlRequest'

// The e2e user is a moderator, who has no clinic-account scope. These specs answer the API in the
// browser as it answers an admin, so they test the page and not the API's rules.
const ADMIN_SCOPES = ['read:submissions', 'write:clinic_memberships']

const CLINIC = { facilityId: 'fake-clinic-1', clinicName: 'Example Clinic' }

type FakeMember = { id: string, email: string, role: 'OWNER' | 'STAFF', claimed: boolean }

/** A fake API for one clinic account. `failAddOns` makes every add-on save fail. */
function fakeClinicApi(options: { failAddOns?: boolean } = {}) {
    const members: FakeMember[] = [{ id: 'member-1', email: 'owner@example.com', role: 'OWNER', claimed: true }]
    const addOns = { offersInterpretation: false, canChangeInterpretation: true, offersSms: false, canChangeSms: true }
    let nextId = 2

    function answer(query: string, variables: Record<string, unknown>): object | null {
        const input = (variables.input ?? {}) as Record<string, unknown>
        if (query.includes('AdminCurrentUserAccess')) {
            return { currentUserAccess: { effectiveScopes: ADMIN_SCOPES } }
        }
        if (query.includes('AdminClinicAccounts')) {
            return { bookingClinics: [CLINIC] }
        }
        if (query.includes('AdminClinicMembers')) {
            return { clinicMembers: members }
        }
        if (query.includes('AdminClinicAccount')) {
            return { bookingClinic: CLINIC, bookingSettings: addOns, clinicMembers: members }
        }
        if (query.includes('AdminInviteClinicMember')) {
            const member: FakeMember = {
                id: `member-${nextId++}`,
                email: String(input.email),
                role: input.role === 'OWNER' ? 'OWNER' : 'STAFF',
                claimed: false
            }
            members.push(member)
            return { inviteClinicMember: member }
        }
        if (query.includes('AdminRemoveClinicMember')) {
            // Like the API, an unknown id removes nothing.
            const index = members.findIndex(member => member.id === variables.id)
            if (index === -1) {
                return { removeClinicMember: { isSuccessful: false } }
            }
            members.splice(index, 1)
            return { removeClinicMember: { isSuccessful: true } }
        }
        if (query.includes('AdminSetBookingInterpretation') && options.failAddOns !== true) {
            addOns.offersInterpretation = input.offersInterpretation === true
            return { setBookingInterpretation: addOns }
        }
        if (query.includes('AdminSetBookingSms') && options.failAddOns !== true) {
            addOns.offersSms = input.offersSms === true
            return { setBookingSms: addOns }
        }
        return null
    }

    return { members, addOns, answer }
}

async function routeApi(page: Page, answer: (query: string, variables: Record<string, unknown>) => object | null) {
    await page.route(url => url.port === '4000', async (route: Route) => {
        const operation = graphqlOperation(route.request())
        if (operation === null) {
            await route.continue()
            return
        }
        const data = answer(operation.query, operation.variables ?? {})
        const body = data === null
            ? { data: null, errors: [{ message: 'Refused', extensions: { code: 'FORBIDDEN' } }] }
            : { data }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
    })
}

test.describe('Clinic accounts', () => {
    test('lists clinic accounts and opens one on its own page', async ({ page }) => {
        await routeApi(page, fakeClinicApi().answer)
        await page.goto('/clinics')

        await page.getByTestId(`mod-clinic-account-link-${CLINIC.facilityId}`).click()

        await expect(page).toHaveURL(new RegExp(`/clinics/${CLINIC.facilityId}$`))
        await expect(page.getByTestId('mod-clinic-account-name')).toHaveText(CLINIC.clinicName)
        await expect(page.getByTestId('mod-clinic-member-member-1')).toContainText('owner@example.com')

        await page.getByTestId('mod-clinic-account-back').click()
        await expect(page).toHaveURL(/\/clinics$/)
    })

    test('lists clinics in the admin table: the whole row opens, search filters by name or ID', async ({ page }) => {
        await routeApi(page, fakeClinicApi().answer)
        await page.goto('/clinics')

        const search = page.getByTestId('mod-submission-search-input')
        await search.fill('no such clinic')
        await expect(page.getByTestId('mod-table-no-results')).toBeVisible()
        await search.fill(CLINIC.facilityId)
        await expect(page.getByTestId(`mod-clinic-account-link-${CLINIC.facilityId}`)).toBeVisible()

        await page.getByRole('cell', { name: CLINIC.facilityId }).click()
        await expect(page).toHaveURL(new RegExp(`/clinics/${CLINIC.facilityId}$`))
    })

    test('invites a member with the chosen role, then removes them after asking', async ({ page }) => {
        const api = fakeClinicApi()
        await routeApi(page, api.answer)
        await page.goto(`/clinics/${CLINIC.facilityId}`)

        await page.getByTestId('mod-clinic-invite-email').fill('new-staff@example.com')
        await page.getByTestId('mod-clinic-invite-role').selectOption('STAFF')
        await page.getByTestId('mod-clinic-invite-submit').click()

        const added = page.getByTestId('mod-clinic-member-member-2')
        await expect(added).toContainText('new-staff@example.com')
        await expect(added).toContainText(enUS.clinicAccount.staff)
        await expect(added).toContainText(enUS.clinicAccount.invitedStatus)
        expect(api.members.find(member => member.id === 'member-2')?.role).toBe('STAFF')

        await page.getByTestId('mod-clinic-member-remove-member-2').click()
        // Nothing is removed until the toast's button is used.
        expect(api.members).toHaveLength(2)
        await page.getByRole('button', { name: enUS.clinicAccount.remove, exact: true }).last().click()
        await expect(added).toHaveCount(0)
        expect(api.members).toHaveLength(1)
    })

    test('turns interpretation and SMS on, each saved on its own', async ({ page }) => {
        const api = fakeClinicApi()
        await routeApi(page, api.answer)
        await page.goto(`/clinics/${CLINIC.facilityId}`)

        // The box follows the saved value, so it changes once the save answers, not on the click.
        const interpretation = page.getByTestId('mod-clinic-interpretation-toggle')
        await interpretation.click()
        await expect(interpretation).toBeChecked()
        expect(api.addOns.offersInterpretation).toBe(true)
        await expect(page.getByTestId('mod-clinic-sms-toggle')).not.toBeChecked()

        await page.getByTestId('mod-clinic-sms-toggle').click()
        await expect(page.getByTestId('mod-clinic-sms-toggle')).toBeChecked()
        expect(api.addOns.offersSms).toBe(true)
    })

    test('keeps an add-on off when the save fails, and says so', async ({ page }) => {
        await routeApi(page, fakeClinicApi({ failAddOns: true }).answer)
        await page.goto(`/clinics/${CLINIC.facilityId}`)

        const interpretation = page.getByTestId('mod-clinic-interpretation-toggle')
        await interpretation.click()

        await expect(page.getByText(enUS.clinicAccount.saveFailed)).toBeVisible()
        await expect(interpretation).not.toBeChecked()
    })

    test('says so when the clinic has no booking account', async ({ page }) => {
        const api = fakeClinicApi()
        await routeApi(page, (query, variables) => (query.includes('query AdminClinicAccount(')
            ? { bookingClinic: null, bookingSettings: null, clinicMembers: [] }
            : api.answer(query, variables)))
        await page.goto('/clinics/not-a-clinic')

        await expect(page.getByTestId('mod-clinic-account-not-found')).toHaveText(enUS.clinicAccount.notFound)
    })
})
