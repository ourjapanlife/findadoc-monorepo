import { describe, expect, it } from 'vitest'
import { isValidWebsite } from '@findadoc/utils'
import { validateOnlineClinicWebsite } from '@findadoc/web-base/utils/formValidations'

describe('validateOnlineClinicWebsite', () => {
    it.each([
        'https://clinic.example.jp/Online',
        'https://online-clinic.example.jp/%E8%A8%BA%E7%99%82',
        'https://online-clinic.example.jp?lang=en',
        'https://online-clinic.example.jp:8443',
        'HTTPS://Online-Clinic.example.jp'
    ])('accepts an https website a moderator can save unchanged: %s', website => {
        expect(validateOnlineClinicWebsite(website)).toBe(true)
        expect(isValidWebsite(website)).toBe(true)
    })

    it.each([
        '',
        'http://online-clinic.example.jp',
        'https:online-clinic.example.jp',
        'https://user:secret@online-clinic.example.jp',
        'javascript:alert(1)',
        'online-clinic'
    ])('refuses a website that is not a plain https link: %s', website => {
        expect(validateOnlineClinicWebsite(website)).toBe(false)
    })
})
