import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import ClinicDashboardTabs from '~/components/ClinicDashboardTabs.vue'
import { clinicDashboardTabs, type ClinicDashboardTab } from '~/utils/clinicDashboardTabs'
import { ClinicMemberRole } from '@findadoc/graphql'

const owner = { role: ClinicMemberRole.Owner }

function tabsFor(ids: ClinicDashboardTab[]) {
    return ids.map(id => ({ id, label: id }))
}

async function mountTabs(ids: ClinicDashboardTab[], current: ClinicDashboardTab, bookingOpen = false) {
    return mountSuspended(ClinicDashboardTabs, {
        props: { tabs: tabsFor(ids), current, bookingOpen, label: 'Clinic dashboard' }
    })
}

describe('ClinicDashboardTabs', () => {
    it('gives a phone a menu button that names the open tab when there are many tabs', async () => {
        const wrapper = await mountTabs(clinicDashboardTabs(owner, owner), 'settings')
        const button = wrapper.get('[data-testid="clinic-dashboard-section-menu"]')

        expect(button.text()).toContain('settings')
        expect(button.attributes('aria-expanded')).toBe('false')
        expect(wrapper.find('[data-testid="clinic-dashboard-menu-tab-team"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('opens the menu with every tab, by group, and marks the open one as the page', async () => {
        const wrapper = await mountTabs(clinicDashboardTabs(owner, owner), 'calendar')
        await wrapper.get('[data-testid="clinic-dashboard-section-menu"]').trigger('click')

        const links = wrapper.findAll('[data-testid^="clinic-dashboard-menu-tab-"]')
        expect(links.map(link => link.text())).to.deep.equal(
            ['requests', 'calendar', 'export', 'listing', 'doctors', 'settings', 'team']
        )
        expect(wrapper.get('[data-testid="clinic-dashboard-menu-tab-calendar"]').attributes('aria-current'))
            .toBe('page')
        expect(wrapper.text()).toContain('Bookings')
        expect(wrapper.text()).toContain('Clinic')
        wrapper.unmount()
    })

    it('keeps a short tab list as one row on a phone, with no menu', async () => {
        const wrapper = await mountTabs(['listing', 'doctors'], 'listing')

        expect(wrapper.find('[data-testid="clinic-dashboard-section-menu"]').exists()).toBe(false)
        expect(wrapper.get('[data-testid="clinic-dashboard-tab-listing"]').attributes('aria-current')).toBe('page')
        wrapper.unmount()
    })

    it('marks no tab as the page while a booking is open', async () => {
        const wrapper = await mountTabs(['requests', 'calendar'], 'requests', true)

        expect(wrapper.get('[data-testid="clinic-dashboard-tab-requests"]').attributes('aria-current'))
            .toBeUndefined()
        wrapper.unmount()
    })
})
