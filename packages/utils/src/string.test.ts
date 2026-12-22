import { describe, expect, it } from 'vitest'
import { FIELD_LIMITS } from './fieldLimits.js'
import { isValidWebsite } from './string.js'

describe('isValidWebsite', () => {
    it('accepts real https addresses a clinic site uses', () => {
        for (const website of [
            'https://www.clinic.jp/access.html',
            'https://clinic.jp/About',
            'https://clinic.jp/%E6%A1%88%E5%86%85',
            'https://www.clinic.jp/?id=Ab',
            'https://clinic.jp?x=1',
            'https://Example.com',
            'https://clinic.jp:8443/'
        ]) {
            expect(isValidWebsite(website), website).toBe(true)
        }
    })

    it('refuses http, a bare host, and other schemes', () => {
        for (const website of [
            'http://example.com',
            'example.com',
            'www.example.com',
            'javascript:alert(1)',
            'data:text/html,hi',
            'ftp://example.com'
        ]) {
            expect(isValidWebsite(website), website).toBe(false)
        }
    })

    it('refuses a host without a dot, an empty label, a login, and spaces', () => {
        expect(isValidWebsite('https://localhost/')).toBe(false)
        expect(isValidWebsite('https://clinic..jp/')).toBe(false)
        expect(isValidWebsite('https://user:pass@clinic.jp/')).toBe(false)
        expect(isValidWebsite('https://clinic.jp/a b')).toBe(false)
    })

    it('refuses an IP address host and a one-letter or numeric TLD', () => {
        for (const website of [
            'https://127.0.0.1/',
            'https://0x7f.1/',
            'https://203.0.113.5:8443/',
            'https://[::1]/',
            'https://[2001:db8::1]/',
            'https://a.b',
            'https://clinic.1'
        ]) {
            expect(isValidWebsite(website), website).toBe(false)
        }
    })

    it('accepts an internationalized domain and TLD', () => {
        expect(isValidWebsite('https://クリニック.jp/')).toBe(true)
        expect(isValidWebsite('https://例え.日本/')).toBe(true)
        expect(isValidWebsite('https://xn--pcka3d5a7l.jp/')).toBe(true)
        expect(isValidWebsite('https://1.2.3.4.example/')).toBe(true)
    })

    it('refuses a scheme without its slashes, which the site could not link', () => {
        expect(isValidWebsite('https:clinic.jp')).toBe(false)
        expect(isValidWebsite('https:/clinic.jp')).toBe(false)
        expect(isValidWebsite('HTTPS://clinic.jp:8443/%E3%81%82')).toBe(true)
    })

    it('refuses an address over the field limit', () => {
        expect(isValidWebsite(`https://clinic.jp/${'a'.repeat(FIELD_LIMITS.website)}`)).toBe(false)
    })

    it('accepts empty, because the field is optional', () => {
        expect(isValidWebsite('')).toBe(true)
    })
})
