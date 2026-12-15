/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    directoryLocaleCodesForPath,
    isPrerenderedDirectoryPath,
    linkPathInLocale,
    switchableLocaleCodes,
    withDirectoryLocaleVariants
} from '@/utils/directoryLocales'
import { DIRECTORY_PRERENDER_LOCALE_CODES, HUB_PRERENDER_LOCALE_CODES, LOCALE_CODES } from '@findadoc/web-base/utils/localePath'

describe('directoryLocaleCodesForPath', () => {
    it('gives hub and facet pages the wider locale list', () => {
        expect(directoryLocaleCodesForPath('/tokyo')).to.equal(HUB_PRERENDER_LOCALE_CODES)
        expect(directoryLocaleCodesForPath('/tokyo/minato')).to.equal(HUB_PRERENDER_LOCALE_CODES)
        expect(directoryLocaleCodesForPath('/zh-CN/tokyo/dentistry')).to.equal(HUB_PRERENDER_LOCALE_CODES)
    })

    it('keeps clinic, doctor, and booking pages in English and Japanese', () => {
        expect(directoryLocaleCodesForPath('/clinic/tokyo/shibuya/clinic--abc')).to.equal(DIRECTORY_PRERENDER_LOCALE_CODES)
        expect(directoryLocaleCodesForPath('/ko-KR/doctor/aiko-tanaka--p1')).to.equal(DIRECTORY_PRERENDER_LOCALE_CODES)
        expect(directoryLocaleCodesForPath('/book/abc')).to.equal(DIRECTORY_PRERENDER_LOCALE_CODES)
    })

    it('is a strict subset of the site locales, English and Japanese first', () => {
        expect(HUB_PRERENDER_LOCALE_CODES.slice(0, 2)).to.deep.equal(['en-US', 'ja-JP'])
        expect(HUB_PRERENDER_LOCALE_CODES.every(code => LOCALE_CODES.includes(code))).to.equal(true)
        expect(HUB_PRERENDER_LOCALE_CODES.length).to.be.lessThan(LOCALE_CODES.length)
    })
})

describe('isPrerenderedDirectoryPath', () => {
    it('is true only for a locale generate writes for that kind of page', () => {
        expect(isPrerenderedDirectoryPath('/zh-CN/tokyo')).to.equal(true)
        expect(isPrerenderedDirectoryPath('/ne-NP/tokyo')).to.equal(false)
        expect(isPrerenderedDirectoryPath('/zh-CN/clinic/tokyo/shibuya/clinic--abc')).to.equal(false)
        expect(isPrerenderedDirectoryPath('/ja-JP/clinic/tokyo/shibuya/clinic--abc')).to.equal(true)
    })
})

describe('withDirectoryLocaleVariants', () => {
    it('writes each page in its own locale list, default locale unprefixed', () => {
        const variants = withDirectoryLocaleVariants(['/clinic/tokyo/shibuya/clinic--abc', '/tokyo'])

        expect(variants).to.deep.equal([
            '/clinic/tokyo/shibuya/clinic--abc',
            '/ja-JP/clinic/tokyo/shibuya/clinic--abc',
            '/tokyo',
            '/ja-JP/tokyo',
            '/zh-CN/tokyo',
            '/vi-VN/tokyo',
            '/ko-KR/tokyo'
        ])
    })
})

describe('linkPathInLocale', () => {
    it('keeps a Japanese page on Japanese pages', () => {
        expect(linkPathInLocale('/tokyo/minato', 'ja-JP')).to.equal('/ja-JP/tokyo/minato')
        expect(linkPathInLocale('/clinic/tokyo/minato/example--abc', 'ja-JP'))
            .to.equal('/ja-JP/clinic/tokyo/minato/example--abc')
        expect(linkPathInLocale('/about', 'ja-JP')).to.equal('/ja-JP/about')
        expect(linkPathInLocale('/', 'ja-JP')).to.equal('/ja-JP')
    })

    it('links a hub in a hub locale, and a clinic or doctor page in English there', () => {
        expect(linkPathInLocale('/tokyo/dentistry', 'zh-CN')).to.equal('/zh-CN/tokyo/dentistry')
        expect(linkPathInLocale('/doctor/example--abc', 'zh-CN')).to.equal('/doctor/example--abc')
    })

    it('links a hub in English from a locale that has no hub pages', () => {
        expect(linkPathInLocale('/tokyo', 'de-DE')).to.equal('/tokyo')
        expect(linkPathInLocale('/terms', 'de-DE')).to.equal('/de-DE/terms')
    })

    it('leaves English links and external links alone', () => {
        expect(linkPathInLocale('/tokyo', 'en-US')).to.equal('/tokyo')
        expect(linkPathInLocale('https://docs.findadoc.jp', 'ja-JP')).to.equal('https://docs.findadoc.jp')
        expect(linkPathInLocale('/search?type=doctor', 'vi-VN')).to.equal('/vi-VN/search?type=doctor')
    })
})

describe('switchableLocaleCodes', () => {
    const ALL = ['en-US', 'ja-JP', 'zh-CN', 'vi-VN', 'ko-KR', 'de-DE']

    it('offers only English and Japanese on a clinic or doctor page', () => {
        expect(switchableLocaleCodes(ALL, '/clinic/tokyo/minato/example--abc', 'en-US')).to.deep.equal(['en-US', 'ja-JP'])
        expect(switchableLocaleCodes(ALL, '/ja-JP/doctor/example--abc', 'ja-JP')).to.deep.equal(['en-US', 'ja-JP'])
    })

    it('offers the hub locales on a hub or facet page', () => {
        expect(switchableLocaleCodes(ALL, '/tokyo/dentistry', 'en-US'))
            .to.deep.equal(['en-US', 'ja-JP', 'zh-CN', 'vi-VN', 'ko-KR'])
    })

    it('keeps the current locale even where the page is not generated in it', () => {
        expect(switchableLocaleCodes(ALL, '/de-DE/tokyo', 'de-DE'))
            .to.deep.equal(['en-US', 'ja-JP', 'zh-CN', 'vi-VN', 'ko-KR', 'de-DE'])
    })

    it('offers every locale on a page that is not a directory page', () => {
        expect(switchableLocaleCodes(ALL, '/about', 'en-US')).to.deep.equal(ALL)
        expect(switchableLocaleCodes(ALL, '/search', 'en-US')).to.deep.equal(ALL)
    })
})
