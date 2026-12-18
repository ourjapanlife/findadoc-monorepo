import { afterEach, describe, expect, it } from 'vitest'
import { clinicDashboardUrl } from '../src/booking/links.js'

describe('clinicDashboardUrl', () => {
    const originalEnv = process.env.NODE_ENV
    const originalClinicsUrl = process.env.CLINICS_URL

    afterEach(() => {
        process.env.NODE_ENV = originalEnv
        if (originalClinicsUrl === undefined) {
            delete process.env.CLINICS_URL
        } else {
            process.env.CLINICS_URL = originalClinicsUrl
        }
    })

    it('links to the clinic in Find a Doc for Clinics, not the site', () => {
        process.env.NODE_ENV = 'production'
        delete process.env.CLINICS_URL
        expect(clinicDashboardUrl('c32c316a-a368-499b-abaf-c5c973cb67e5'))
            .toBe('https://clinics.findadoc.jp/c32c316a-a368-499b-abaf-c5c973cb67e5')
    })

    it('links to the local clinics app outside production', () => {
        process.env.NODE_ENV = 'development'
        delete process.env.CLINICS_URL
        expect(clinicDashboardUrl('facility-1')).toBe('http://localhost:3002/facility-1')
    })

    it('uses CLINICS_URL, so a deployed API that is not production links its own clinics app', () => {
        process.env.NODE_ENV = 'development'
        process.env.CLINICS_URL = 'https://clinics.staging.example/'
        expect(clinicDashboardUrl('facility-1')).toBe('https://clinics.staging.example/facility-1')
    })

    it('ignores a CLINICS_URL that is not an absolute http(s) origin', () => {
        process.env.NODE_ENV = 'production'
        process.env.CLINICS_URL = 'clinics.staging.example'
        expect(clinicDashboardUrl('facility-1')).toBe('https://clinics.findadoc.jp/facility-1')
    })

    it('keeps a stray character in the id inside the path', () => {
        process.env.NODE_ENV = 'production'
        delete process.env.CLINICS_URL
        expect(clinicDashboardUrl('a/b?c')).toBe('https://clinics.findadoc.jp/a%2Fb%3Fc')
    })
})
