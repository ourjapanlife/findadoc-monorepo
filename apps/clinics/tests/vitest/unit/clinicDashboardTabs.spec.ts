import { describe, expect, it } from 'vitest'
import { ClinicMemberRole } from '@findadoc/graphql'
import { clinicDashboardTabGroups, clinicDashboardTabs, selectedClinicDashboardTab } from '~/utils/clinicDashboardTabs'

const owner = { role: ClinicMemberRole.Owner }
const staff = { role: ClinicMemberRole.Staff }
// The API sends role null to an admin who is not a member of the clinic.
const notMember = { role: null }

describe('clinicDashboardTabs', () => {
    it('adds listing and doctors for a listing owner, between the booking and owner tabs', () => {
        expect(clinicDashboardTabs(owner, owner)).to.deep.equal(
            ['requests', 'calendar', 'export', 'listing', 'doctors', 'settings', 'team']
        )
    })

    it('gives a listing-only owner listing and doctors', () => {
        expect(clinicDashboardTabs(null, owner)).to.deep.equal(['listing', 'doctors'])
    })

    it('gives listing staff the listing only', () => {
        expect(clinicDashboardTabs(null, staff)).to.deep.equal(['listing'])
    })

    it('opens the listing tab for a listing-only clinic when none is asked for', () => {
        expect(selectedClinicDashboardTab(undefined, clinicDashboardTabs(null, owner))).to.equal('listing')
    })

    it('gives the owner requests, calendar, export, settings, and team', () => {
        expect(clinicDashboardTabs(owner)).to.deep.equal(['requests', 'calendar', 'export', 'settings', 'team'])
    })

    it('gives staff requests, calendar, and export (#207)', () => {
        expect(clinicDashboardTabs(staff)).to.deep.equal(['requests', 'calendar', 'export'])
    })

    it('gives an admin who is not a member no tab: clinic accounts are set up in the admin app', () => {
        expect(clinicDashboardTabs(notMember)).to.deep.equal([])
    })

    it('gives nothing before the clinic loads', () => {
        expect(clinicDashboardTabs(null)).to.deep.equal([])
    })
})

describe('selectedClinicDashboardTab', () => {
    it('opens the requested tab when the user has it', () => {
        expect(selectedClinicDashboardTab('calendar', clinicDashboardTabs(staff))).to.equal('calendar')
    })

    it('does not open team for staff who ask for it', () => {
        expect(selectedClinicDashboardTab('team', clinicDashboardTabs(staff))).to.equal('requests')
    })

    it('falls back to the first tab for a tab the user lacks or an unknown value', () => {
        expect(selectedClinicDashboardTab('settings', clinicDashboardTabs(staff))).to.equal('requests')
        expect(selectedClinicDashboardTab(['team'], clinicDashboardTabs(owner))).to.equal('requests')
    })
})

describe('clinicDashboardTabGroups', () => {
    function groupIds(tabs: ReturnType<typeof clinicDashboardTabs>) {
        return clinicDashboardTabGroups(tabs.map(id => ({ id })))
            .map(group => ({ id: group.id, tabs: group.tabs.map(item => item.id) }))
    }

    it('puts booking tabs under Bookings and the rest under Clinic, in order', () => {
        expect(groupIds(clinicDashboardTabs(owner, owner))).to.deep.equal([
            { id: 'bookings', tabs: ['requests', 'calendar', 'export'] },
            { id: 'clinic', tabs: ['listing', 'doctors', 'settings', 'team'] }
        ])
    })

    it('leaves out a group with no tab', () => {
        expect(groupIds(clinicDashboardTabs(null, owner))).to.deep.equal([
            { id: 'clinic', tabs: ['listing', 'doctors'] }
        ])
        expect(groupIds(clinicDashboardTabs(staff))).to.deep.equal([
            { id: 'bookings', tabs: ['requests', 'calendar', 'export'] }
        ])
    })
})
