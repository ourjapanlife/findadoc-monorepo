import { expect } from 'chai'
import { findadocClinicDashboardUrl } from '~/utils/clinicHostTargets'

const FACILITY_ID = 'c32c316a-a368-499b-abaf-c5c973cb67e5'

describe('findadocClinicDashboardUrl', () => {
    it('opens one clinic in the clinics app, or the clinic picker without an id', () => {
        expect(findadocClinicDashboardUrl(FACILITY_ID, 'multilingual-online-clinic.findadoc.jp'))
            .to.equal(`https://clinics.findadoc.jp/${FACILITY_ID}`)
        expect(findadocClinicDashboardUrl(null, 'www.findadoc.jp')).to.equal('https://clinics.findadoc.jp/')
        expect(findadocClinicDashboardUrl('', undefined)).to.equal('https://clinics.findadoc.jp/')
    })

    it('links a local clinic host to the local clinics app', () => {
        expect(findadocClinicDashboardUrl(FACILITY_ID, 'multilingual-online-clinic.localhost:3000'))
            .to.equal(`http://localhost:3002/${FACILITY_ID}`)
        expect(findadocClinicDashboardUrl(undefined, '127.0.0.1:3000')).to.equal('http://localhost:3002/')
    })
})
