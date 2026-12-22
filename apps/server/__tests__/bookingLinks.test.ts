import { afterEach, describe, expect, it } from 'vitest'
import { clinicDashboardUrl, patientBookingUrl } from '../src/booking/links.js'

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

describe('patientBookingUrl', () => {
    const originalEnv = process.env.NODE_ENV
    const originalBookUrl = process.env.BOOK_URL
    const token = 'patient-token'

    afterEach(() => {
        process.env.NODE_ENV = originalEnv
        if (originalBookUrl === undefined) {
            delete process.env.BOOK_URL
        } else {
            process.env.BOOK_URL = originalBookUrl
        }
    })

    it('links to the manage page in the book app, in the patient\'s language, with the token in the fragment', () => {
        process.env.NODE_ENV = 'production'
        delete process.env.BOOK_URL
        expect(patientBookingUrl(token, 'en-US')).toBe(`https://book.findadoc.jp/manage#${token}`)
        expect(patientBookingUrl(token, 'ja-JP')).toBe(`https://book.findadoc.jp/ja-JP/manage#${token}`)
    })

    it('links to the local book app outside production', () => {
        process.env.NODE_ENV = 'development'
        delete process.env.BOOK_URL
        expect(patientBookingUrl(token, 'vi-VN')).toBe(`http://localhost:3003/vi-VN/manage#${token}`)
    })

    it('uses BOOK_URL, so a deployed API that is not production links its own book app', () => {
        process.env.NODE_ENV = 'development'
        process.env.BOOK_URL = 'https://book.staging.example/'
        expect(patientBookingUrl(token, 'en-US')).toBe(`https://book.staging.example/manage#${token}`)
    })

    it('ignores a BOOK_URL that is not an absolute http(s) origin', () => {
        process.env.NODE_ENV = 'production'
        process.env.BOOK_URL = 'book.staging.example'
        expect(patientBookingUrl(token, 'en-US')).toBe(`https://book.findadoc.jp/manage#${token}`)
    })
})
