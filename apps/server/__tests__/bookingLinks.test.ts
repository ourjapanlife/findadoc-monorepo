import { afterEach, describe, expect, it } from 'vitest'
import { clinicDashboardUrl } from '../src/booking/links.js'

describe('clinicDashboardUrl', () => {
    const originalEnv = process.env.NODE_ENV

    afterEach(() => {
        process.env.NODE_ENV = originalEnv
    })

    it('links to the clinic in Find a Doc for Clinics, not the site', () => {
        process.env.NODE_ENV = 'production'
        expect(clinicDashboardUrl('c32c316a-a368-499b-abaf-c5c973cb67e5'))
            .toBe('https://clinics.findadoc.jp/c32c316a-a368-499b-abaf-c5c973cb67e5')
    })

    it('links to the local clinics app outside production', () => {
        process.env.NODE_ENV = 'development'
        expect(clinicDashboardUrl('facility-1')).toBe('http://localhost:3002/facility-1')
    })

    it('keeps a stray character in the id inside the path', () => {
        process.env.NODE_ENV = 'production'
        expect(clinicDashboardUrl('a/b?c')).toBe('https://clinics.findadoc.jp/a%2Fb%3Fc')
    })
})
