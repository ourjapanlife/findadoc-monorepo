/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    googleTagAfterNavigation,
    googleTagNavigation,
    isGoogleTagExcludedPath
} from '@/utils/analyticsExclusions'

describe('isGoogleTagExcludedPath', () => {
    it('excludes booking and signed-in pages with or without a locale prefix', () => {
        const paths = ['/book/x', '/ja-JP/book/x', '/book/manage?token=t', '/ja-JP/clinic-dashboard', '/dashboard']
        for (const path of paths) {
            expect(isGoogleTagExcludedPath(path), path).to.equal(true)
        }
    })

    it('excludes booking paths in any letter case, as the router matches them', () => {
        for (const path of ['/Book/x', '/ja-jp/book/x', '/JA-JP/Book/x', '/BOOK', '/zh-cn/Clinic-Dashboard', '/%62ook/x']) {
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
        const done = { failed: false, tagLoaded: false }
        expect(googleTagAfterNavigation({ ...done, toPath: '/search', consentGranted: true })).to.equal('load')
        expect(googleTagAfterNavigation({ ...done, toPath: '/search', consentGranted: false })).to.equal('none')
        expect(googleTagAfterNavigation({ ...done, toPath: '/Book/x', consentGranted: true })).to.equal('none')
    })

    it('does nothing after a cancelled navigation, so a booking form left on screen stays without the tag', () => {
        expect(googleTagAfterNavigation({ toPath: '/clinic/a', failed: true, tagLoaded: false, consentGranted: true }))
            .to.equal('none')
    })

    it('reloads a booking page that a tag reached during the navigation', () => {
        const loaded = { failed: false, tagLoaded: true, consentGranted: true }
        expect(googleTagAfterNavigation({ ...loaded, toPath: '/book/x' })).to.equal('reload')
        expect(googleTagAfterNavigation({ ...loaded, toPath: '/ja-JP/book/manage' })).to.equal('reload')
        expect(googleTagAfterNavigation({ ...loaded, toPath: '/search' })).to.equal('none')
    })
})
