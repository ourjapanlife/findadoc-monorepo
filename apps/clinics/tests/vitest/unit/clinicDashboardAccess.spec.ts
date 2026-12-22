import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ClinicMemberRole, type BookingClinic, type ClinicMember, type ManagedListing } from '@findadoc/graphql'

const fetchBookingClinic = vi.fn()
const fetchClinicAdmin = vi.fn()
const inviteClinicMember = vi.fn()

vi.mock('~/utils/staffQuery', () => ({
    fetchBookingClinic: (id: string) => fetchBookingClinic(id),
    fetchClinicAdmin: (id: string) => fetchClinicAdmin(id),
    inviteClinicMember: (...args: unknown[]) => inviteClinicMember(...args),
    removeClinicMember: vi.fn()
}))
const fetchManagedListing = vi.fn()

vi.mock('~/utils/listingQuery', () => ({
    fetchManagedListing: (id: string) => fetchManagedListing(id),
    fetchFacility: () => Promise.resolve(null)
}))
vi.mock('~/stores/myBookingClinicsStore', () => ({
    useMyBookingClinicsStore: () => ({ clinics: null })
}))
vi.mock('@findadoc/web-base/composables/useAppToast', () => ({
    useAppToast: () => ({ error: vi.fn(), success: vi.fn(), info: vi.fn(), warning: vi.fn() })
}))

const { default: ClinicTeamPanel } = await import('~/components/ClinicTeamPanel.vue')
const { default: ClinicDashboardPage } = await import('~/pages/[facilityId].vue')

// Fake clinic and members only.
const FACILITY_ID = 'fake-clinic-1'
const OWNER = { id: 'member-1', facilityId: FACILITY_ID, email: 'owner@example.com', role: ClinicMemberRole.Owner }
const STAFF = { id: 'member-2', facilityId: FACILITY_ID, email: 'staff@example.com', role: ClinicMemberRole.Staff }

function members(): ClinicMember[] {
    return [OWNER, STAFF].map(member => ({ ...member, claimed: true, createdDate: '' }))
}

// An admin who is not a member has role null; a member here is not an admin.
function clinic(role: ClinicMemberRole | null): BookingClinic {
    return {
        facilityId: FACILITY_ID,
        clinicName: 'Example Clinic',
        role,
        isAdmin: role === null,
        requestedCount: 0,
        takesPayment: false,
        branding: null
    } satisfies BookingClinic
}

describe('ClinicTeamPanel', () => {
    beforeEach(() => {
        fetchClinicAdmin.mockReset().mockResolvedValue({ settings: null, members: members(), formTypes: [] })
        inviteClinicMember.mockReset().mockResolvedValue({ ...STAFF, id: 'member-3' })
    })

    it('invites as staff only, with no role to choose', async () => {
        const panel = await mountSuspended(ClinicTeamPanel, { props: { facilityId: FACILITY_ID } })
        await flushPromises()

        expect(panel.find('select').exists()).toBe(false)
        await panel.get('[data-testid="clinic-invite-email"]').setValue('new@example.com')
        await panel.get('form').trigger('submit')
        await flushPromises()

        expect(inviteClinicMember).toHaveBeenCalledWith(FACILITY_ID, 'new@example.com', ClinicMemberRole.Staff)
    })

    it('lets the owner remove staff but not an owner', async () => {
        const panel = await mountSuspended(ClinicTeamPanel, { props: { facilityId: FACILITY_ID } })
        await flushPromises()

        expect(panel.find(`[data-testid="clinic-member-remove-${STAFF.id}"]`).exists()).toBe(true)
        expect(panel.find(`[data-testid="clinic-member-remove-${OWNER.id}"]`).exists()).toBe(false)
    })
})

describe('clinic dashboard page', () => {
    beforeEach(() => {
        fetchBookingClinic.mockReset()
        // By default the clinic has no listing managed through a claim.
        fetchManagedListing.mockReset().mockResolvedValue(null)
        fetchClinicAdmin.mockReset().mockResolvedValue({ settings: null, members: members(), formTypes: [] })
    })

    it('shows an admin who is not a member the no-access message and no tab', async () => {
        // The API answers an admin who is not a member with role null.
        fetchBookingClinic.mockResolvedValue(clinic(null))
        const page = await mountSuspended(ClinicDashboardPage, { route: `/${FACILITY_ID}` })
        await flushPromises()

        expect(page.find('[data-testid="clinic-dashboard-no-access"]').exists()).toBe(true)
        expect(page.find('[data-testid^="clinic-dashboard-tab-"]').exists()).toBe(false)
        page.unmount()
    })

    it('gives the owner the Team tab', async () => {
        fetchBookingClinic.mockResolvedValue(clinic(ClinicMemberRole.Owner))
        const page = await mountSuspended(ClinicDashboardPage, { route: `/${FACILITY_ID}?tab=team` })
        await flushPromises()

        expect(page.find('[data-testid="clinic-dashboard-no-access"]').exists()).toBe(false)
        expect(page.find('[data-testid="clinic-dashboard-tab-team"]').exists()).toBe(true)
        // A page left mounted would follow the next test's route to a tab this test did not mock.
        page.unmount()
    })

    it('gives the owner of a listing-only clinic the listing and doctors tabs, and no booking tab', async () => {
        fetchBookingClinic.mockResolvedValue(null)
        fetchManagedListing.mockResolvedValue({
            facilityId: FACILITY_ID,
            nameEn: 'Example Clinic',
            nameJa: '例クリニック',
            role: ClinicMemberRole.Owner,
            hasBookingPlan: false,
            pendingChange: null,
            professionals: []
        } satisfies ManagedListing)
        const page = await mountSuspended(ClinicDashboardPage, { route: `/${FACILITY_ID}` })
        await flushPromises()

        expect(page.find('[data-testid="clinic-dashboard-tab-listing"]').exists()).toBe(true)
        expect(page.find('[data-testid="clinic-dashboard-tab-doctors"]').exists()).toBe(true)
        expect(page.find('[data-testid="clinic-dashboard-tab-requests"]').exists()).toBe(false)
        expect(page.find('[data-testid="clinic-dashboard-tab-team"]').exists()).toBe(false)
        expect(page.find('[data-testid="clinic-listing-panel"]').exists()).toBe(true)
        page.unmount()
    })
})
