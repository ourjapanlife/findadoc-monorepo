import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClinicMemberRole } from '@findadoc/graphql'
import type { ClinicAccountDetail, ClinicAddOns, ClinicMemberRow } from '~/utils/clinicAccounts'

const fetchClinicAccount = vi.fn()
const fetchClinicMembers = vi.fn()
const setClinicAddOn = vi.fn()
const setBookingPlan = vi.fn()

vi.mock('~/utils/clinicAccounts', async importOriginal => ({
    ...await importOriginal<typeof import('~/utils/clinicAccounts')>(),
    fetchClinicAccount: (id: string) => fetchClinicAccount(id),
    fetchClinicMembers: (id: string) => fetchClinicMembers(id),
    setClinicAddOn: (...args: unknown[]) => setClinicAddOn(...args),
    setBookingPlan: (...args: unknown[]) => setBookingPlan(...args)
}))
vi.mock('@findadoc/web-base/composables/useAppToast', () => ({
    useAppToast: () => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() })
}))

const { default: ModClinicAccount } = await import('~/components/moderation/ModClinicAccount.vue')

// Fake clinic and members only.
const FACILITY_ID = 'fake-clinic-1'
const OWNER: ClinicMemberRow = { id: 'member-1', email: 'owner@example.com', role: ClinicMemberRole.Owner, claimed: true }
const STAFF: ClinicMemberRow = { id: 'member-2', email: 'staff@example.com', role: ClinicMemberRole.Staff, claimed: false }
const ADD_ONS_OFF: ClinicAddOns = {
    offersInterpretation: false,
    canChangeInterpretation: true,
    offersSms: false,
    canChangeSms: true
}

function account(members: ClinicMemberRow[]): ClinicAccountDetail {
    return {
        clinic: { facilityId: FACILITY_ID, clinicName: 'Example Clinic' },
        members,
        addOns: ADD_ONS_OFF,
        hasBookingPlan: true
    }
}

/** A promise the test resolves when it chooses, to order two requests. */
function deferred<T>() {
    let resolve: (value: T) => void = () => undefined
    const promise = new Promise<T>(done => {
        resolve = done
    })
    return { promise, resolve }
}

async function mountAccount() {
    const page = await mountSuspended(ModClinicAccount, { props: { facilityId: FACILITY_ID } })
    await flushPromises()
    return page
}

const interpretationBox = '[data-testid="mod-clinic-interpretation-toggle"]'
const smsBox = '[data-testid="mod-clinic-sms-toggle"]'

describe('ModClinicAccount', () => {
    beforeEach(() => {
        fetchClinicAccount.mockReset().mockResolvedValue(account([OWNER]))
        fetchClinicMembers.mockReset()
        setClinicAddOn.mockReset()
        setBookingPlan.mockReset()
    })

    it('locks both add-ons while one saves, so a second click is never dropped', async () => {
        const save = deferred<ClinicAddOns>()
        setClinicAddOn.mockReturnValue(save.promise)
        const page = await mountAccount()

        await page.get(interpretationBox).setValue(true)
        expect(page.get(interpretationBox).attributes('disabled')).toBeDefined()
        expect(page.get(smsBox).attributes('disabled')).toBeDefined()

        save.resolve({ ...ADD_ONS_OFF, offersInterpretation: true })
        await flushPromises()
        expect(page.get(smsBox).attributes('disabled')).toBeUndefined()
        expect((page.get(interpretationBox).element as HTMLInputElement).checked).toBe(true)
    })

    it('keeps members refreshed during a save and the saved add-on after it', async () => {
        const save = deferred<ClinicAddOns>()
        setClinicAddOn.mockReturnValue(save.promise)
        fetchClinicMembers.mockResolvedValue([OWNER, STAFF])
        const page = await mountAccount()

        await page.get(interpretationBox).setValue(true)
        // An invite finishes and refreshes the members before the save answers.
        page.findComponent({ name: 'ModClinicMembers' }).vm.$emit('changed')
        await flushPromises()
        save.resolve({ ...ADD_ONS_OFF, offersInterpretation: true })
        await flushPromises()

        expect(page.find(`[data-testid="mod-clinic-member-${STAFF.id}"]`).exists()).toBe(true)
        expect((page.get(interpretationBox).element as HTMLInputElement).checked).toBe(true)
    })

    it('ignores a save that answers after the page moved to another clinic', async () => {
        const save = deferred<ClinicAddOns>()
        setClinicAddOn.mockReturnValue(save.promise)
        const other: ClinicAccountDetail = {
            clinic: { facilityId: 'fake-clinic-2', clinicName: 'Other Clinic' },
            members: [STAFF],
            addOns: ADD_ONS_OFF,
            hasBookingPlan: true
        }
        const page = await mountAccount()

        await page.get(interpretationBox).setValue(true)
        fetchClinicAccount.mockResolvedValue(other)
        await page.setProps({ facilityId: other.clinic.facilityId })
        await flushPromises()
        expect(page.get(smsBox).attributes('disabled')).toBeUndefined()

        save.resolve({ ...ADD_ONS_OFF, offersInterpretation: true })
        await flushPromises()
        expect(page.get('[data-testid="mod-clinic-account-name"]').text()).toBe('Other Clinic')
        expect((page.get(interpretationBox).element as HTMLInputElement).checked).toBe(false)
        expect(page.find(`[data-testid="mod-clinic-member-${OWNER.id}"]`).exists()).toBe(false)
    })

    it('keeps the latest member refresh when an older one answers last', async () => {
        const older = deferred<ClinicMemberRow[]>()
        const newer = deferred<ClinicMemberRow[]>()
        fetchClinicMembers.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
        const page = await mountAccount()
        const members = page.findComponent({ name: 'ModClinicMembers' })

        // An invite adds staff, then a removal takes them away again before the first refresh answers.
        members.vm.$emit('changed')
        members.vm.$emit('changed')
        newer.resolve([OWNER])
        await flushPromises()
        older.resolve([OWNER, STAFF])
        await flushPromises()

        expect(page.find(`[data-testid="mod-clinic-member-${STAFF.id}"]`).exists()).toBe(false)
    })

    it('says when the member list could not be refreshed, and its retry updates only the members', async () => {
        setClinicAddOn.mockResolvedValue({ ...ADD_ONS_OFF, offersSms: true })
        fetchClinicMembers.mockResolvedValueOnce(null).mockResolvedValueOnce([OWNER, STAFF])
        const page = await mountAccount()
        await page.get(smsBox).setValue(true)
        await flushPromises()

        page.findComponent({ name: 'ModClinicMembers' }).vm.$emit('changed')
        await flushPromises()
        expect(page.find('[data-testid="mod-clinic-members-refresh-error"]').exists()).toBe(true)
        expect(page.find(`[data-testid="mod-clinic-member-${OWNER.id}"]`).exists()).toBe(true)

        await page.get('[data-testid="mod-clinic-members-refresh-retry"]').trigger('click')
        await flushPromises()
        expect(page.find('[data-testid="mod-clinic-members-refresh-error"]').exists()).toBe(false)
        expect(page.find(`[data-testid="mod-clinic-member-${STAFF.id}"]`).exists()).toBe(true)
        expect((page.get(smsBox).element as HTMLInputElement).checked).toBe(true)
    })

    it('refreshes only the members after a member change, never the add-ons', async () => {
        setClinicAddOn.mockResolvedValue({ ...ADD_ONS_OFF, offersSms: true })
        fetchClinicMembers.mockResolvedValue([OWNER, STAFF])
        const page = await mountAccount()

        await page.get(smsBox).setValue(true)
        await flushPromises()
        page.findComponent({ name: 'ModClinicMembers' }).vm.$emit('changed')
        await flushPromises()

        expect(fetchClinicAccount).toHaveBeenCalledTimes(1)
        expect((page.get(smsBox).element as HTMLInputElement).checked).toBe(true)
        expect(page.find(`[data-testid="mod-clinic-member-${STAFF.id}"]`).exists()).toBe(true)
    })

    describe('takes bookings', () => {
        const bookingBox = '[data-testid="mod-clinic-booking-plan-toggle"]'

        it('shows whether the clinic has a booking plan', async () => {
            fetchClinicAccount.mockResolvedValue({ ...account([OWNER]), hasBookingPlan: false })
            const page = await mountAccount()

            expect((page.get(bookingBox).element as HTMLInputElement).checked).toBe(false)
        })

        it('turns booking on and shows the saved answer', async () => {
            fetchClinicAccount.mockResolvedValue({ ...account([OWNER]), hasBookingPlan: false })
            setBookingPlan.mockResolvedValue(true)
            const page = await mountAccount()

            await page.get(bookingBox).setValue(true)
            await flushPromises()

            expect(setBookingPlan).toHaveBeenCalledWith(FACILITY_ID, true)
            expect((page.get(bookingBox).element as HTMLInputElement).checked).toBe(true)
        })

        it('keeps the switch as it was when the API refuses', async () => {
            setBookingPlan.mockResolvedValue(null)
            const page = await mountAccount()

            await page.get(bookingBox).setValue(false)
            await flushPromises()

            expect((page.get(bookingBox).element as HTMLInputElement).checked).toBe(true)
        })
    })
})
