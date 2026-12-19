import { describe, expect, it } from 'vitest'
import {
    bookOrigin,
    bookPagePath,
    bookPageUrl,
    isLocalRequestHost,
    siteOrigin
} from '@findadoc/web-base/utils/booking/bookUrl'

const FACILITY_ID = 'c32c316a-a368-499b-abaf-c5c973cb67e5'

describe('book URLs', () => {
    it('puts a clinic\'s Book page in the book app, under the site\'s locale prefix', () => {
        expect(bookPagePath(FACILITY_ID)).toBe(`/${FACILITY_ID}`)
        expect(bookPagePath(FACILITY_ID, { localeCode: 'ja-JP', query: { duration: 30 } }))
            .toBe(`/ja-JP/${FACILITY_ID}?duration=30`)
        expect(bookPageUrl(FACILITY_ID, { requestHost: 'www.findadoc.jp', localeCode: 'en-US' }))
            .toBe(`https://book.findadoc.jp/${FACILITY_ID}`)
    })

    it('carries ?preview=1 so the book app sets its own preview cookie', () => {
        expect(bookPageUrl(FACILITY_ID, {
            requestHost: 'multilingual-online-clinic.findadoc.jp',
            localeCode: 'ko-KR',
            query: { practitioner: 'hp-1' },
            preview: '1'
        })).toBe(`https://book.findadoc.jp/ko-KR/${FACILITY_ID}?practitioner=hp-1&preview=1`)
        expect(bookPagePath(FACILITY_ID, { preview: '0' })).toBe(`/${FACILITY_ID}`)
    })

    it('links a local page to the local apps and anything else to production', () => {
        for (const host of ['localhost:3000', 'multilingual-online-clinic.localhost:4242', '127.0.0.1:3003']) {
            expect(isLocalRequestHost(host)).toBe(true)
            expect(bookOrigin(host)).toBe('http://localhost:3003')
            expect(siteOrigin(host)).toBe('http://localhost:3000')
        }
        for (const host of ['www.findadoc.jp', 'book.findadoc.jp', 'localhost.example.com', undefined]) {
            expect(isLocalRequestHost(host)).toBe(false)
            expect(bookOrigin(host)).toBe('https://book.findadoc.jp')
            expect(siteOrigin(host)).toBe('https://www.findadoc.jp')
        }
    })
})
