/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    googleTagNavigation,
    isGoogleTagExcludedPath,
    shouldLoadGoogleTagAfter
} from '@/utils/analyticsExclusions'

describe('isGoogleTagExcludedPath', () => {
    it('excludes booking and signed-in pages with or without a locale prefix', () => {
        const paths = ['/book/x', '/ja-JP/book/x', '/book/manage?token=t', '/my-page', '/clinic-dashboard/a', '/dashboard']
        for (const path of paths) {
            expect(isGoogleTagExcludedPath(path), path).to.equal(true)
        }
    })

    it('excludes booking paths in any letter case, as the router matches them', () => {
        for (const path of ['/Book/x', '/ja-jp/book/x', '/JA-JP/Book/x', '/BOOK', '/zh-cn/My-Page', '/%62ook/x']) {
            expect(isGoogleTagExcludedPath(path), path).to.equal(true)
        }
    })

    it('keeps the tag on public pages', () => {
        for (const path of ['/', '/ja-JP', '/search', '/ja-jp/tokyo', '/bookings-guide', '/insurance#book']) {
            expect(isGoogleTagExcludedPath(path), path).to.equal(false)
        }
    })
})

describe('google tag router guard', () => {
    it('reloads the page when a loaded tag would follow the visitor onto a booking page', () => {
        expect(googleTagNavigation('/JA-JP/Book/x', true)).to.equal('reload')
        expect(googleTagNavigation('/book/manage', true)).to.equal('reload')
    })

    it('navigates normally when the tag is not loaded or the page is public', () => {
        expect(googleTagNavigation('/book/x', false)).to.equal('continue')
        expect(googleTagNavigation('/search', true)).to.equal('continue')
    })

    it('loads the tag after a navigation only on a public page with consent', () => {
        expect(shouldLoadGoogleTagAfter('/search', true)).to.equal(true)
        expect(shouldLoadGoogleTagAfter('/search', false)).to.equal(false)
        expect(shouldLoadGoogleTagAfter('/Book/x', true)).to.equal(false)
    })
})
