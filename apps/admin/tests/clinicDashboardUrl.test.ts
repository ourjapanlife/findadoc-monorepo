import { describe, expect, it } from 'vitest'
import { clinicDashboardUrl, PRODUCTION_SITE_ORIGIN } from '../utils/adminAccess'

describe('clinicDashboardUrl', () => {
    it('opens the clinic dashboard on the site', () => {
        expect(clinicDashboardUrl(PRODUCTION_SITE_ORIGIN, 'fac-1')).toBe('https://www.findadoc.jp/clinic-dashboard/fac-1')
    })
})
