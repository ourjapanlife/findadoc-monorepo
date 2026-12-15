import { describe, expect, it } from 'vitest'
import { ClinicMemberRole } from '@findadoc/graphql'
import { clinicDashboardTabs, selectedClinicDashboardTab } from '~/utils/booking/clinicDashboardTabs'

const owner = { role: ClinicMemberRole.Owner }
const staff = { role: ClinicMemberRole.Staff }
// The API sends role null to an admin who is not a member of the clinic.
const notMember = { role: null }

describe('clinicDashboardTabs', () => {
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
