/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { COLOR_SCHEME_BOOTSTRAP } from '@findadoc/web-base/utils/colorSchemeBootstrap'
import {
    isUmamiExcludedPath,
    UMAMI_BEFORE_SEND,
    UMAMI_BEFORE_SEND_BOOTSTRAP,
    umamiScript
} from '@/utils/nuxt/appHead'
import { entityDirectoryVitePlugins } from '@/utils/nuxt/entityDirectoryGenerate'

describe('umamiScript', () => {
    const previousUrl = process.env.NUXT_PUBLIC_UMAMI_URL
    const previousSiteId = process.env.NUXT_PUBLIC_UMAMI_SITE_ID
    const previousNodeEnv = process.env.NODE_ENV

    afterEach(() => {
        process.env.NODE_ENV = previousNodeEnv
        if (previousUrl === undefined) {
            delete process.env.NUXT_PUBLIC_UMAMI_URL
        } else {
            process.env.NUXT_PUBLIC_UMAMI_URL = previousUrl
        }
        if (previousSiteId === undefined) {
            delete process.env.NUXT_PUBLIC_UMAMI_SITE_ID
        } else {
            process.env.NUXT_PUBLIC_UMAMI_SITE_ID = previousSiteId
        }
    })

    it('emits nothing outside production, even when env vars look set', () => {
        process.env.NODE_ENV = 'test'
        process.env.NUXT_PUBLIC_UMAMI_URL = 'https://analytics.example/script.js'
        process.env.NUXT_PUBLIC_UMAMI_SITE_ID = 'abc'
        expect(umamiScript()).to.deep.equal([])
    })

    it('treats the literal quoted-empty deploy values as unset', () => {
        process.env.NODE_ENV = 'production'
        process.env.NUXT_PUBLIC_UMAMI_URL = '""'
        process.env.NUXT_PUBLIC_UMAMI_SITE_ID = '""'
        expect(umamiScript()).to.deep.equal([])
    })

    it('emits a same-origin tag when production has a real URL and site id', () => {
        process.env.NODE_ENV = 'production'
        process.env.NUXT_PUBLIC_UMAMI_URL = 'https://analytics.example/script.js'
        process.env.NUXT_PUBLIC_UMAMI_SITE_ID = 'site-1'
        expect(umamiScript()).to.deep.equal([{
            innerHTML: UMAMI_BEFORE_SEND_BOOTSTRAP,
            tagPosition: 'head'
        }, {
            src: '/stats.js',
            async: true,
            defer: true,
            'data-website-id': 'site-1',
            'data-host-url': '/',
            'data-domains': 'www.findadoc.jp,findadoc.jp',
            'data-exclude-hash': 'true',
            'data-before-send': UMAMI_BEFORE_SEND
        }])
    })

    it('does not put the upstream host in the page', () => {
        process.env.NODE_ENV = 'production'
        process.env.NUXT_PUBLIC_UMAMI_URL = 'https://cloud.umami.is/script.js'
        process.env.NUXT_PUBLIC_UMAMI_SITE_ID = 'site-1'
        expect(JSON.stringify(umamiScript())).to.not.include('umami.is')
    })

    it('emits nothing when the script URL is not http(s)', () => {
        process.env.NODE_ENV = 'production'
        process.env.NUXT_PUBLIC_UMAMI_URL = 'not a url'
        process.env.NUXT_PUBLIC_UMAMI_SITE_ID = 'site-1'
        expect(umamiScript()).to.deep.equal([])
    })
})

type BeforeSend = (type: string, payload: { url?: string }) => unknown

function installedBeforeSend(): BeforeSend {
    new Function(UMAMI_BEFORE_SEND_BOOTSTRAP)()
    const hook = (window as unknown as Record<string, unknown>)[UMAMI_BEFORE_SEND]
    if (typeof hook !== 'function') {
        throw new Error('before-send hook was not installed')
    }
    return hook as BeforeSend
}

describe('isUmamiExcludedPath', () => {
    it('excludes signed-in pages in every locale', () => {
        expect(isUmamiExcludedPath('/clinic-dashboard')).to.equal(true)
        expect(isUmamiExcludedPath('/clinic-dashboard/edit-facility/abc?x=1')).to.equal(true)
        expect(isUmamiExcludedPath('/ja-JP/clinic-dashboard?view=facilities')).to.equal(true)
        expect(isUmamiExcludedPath('/clinic-dashboard/abc')).to.equal(true)
        expect(isUmamiExcludedPath('/vi-VN/dashboard')).to.equal(true)
    })

    it('excludes the sign-in page that leads to them', () => {
        expect(isUmamiExcludedPath('/login')).to.equal(true)
        expect(isUmamiExcludedPath('/login?returnTo=%2Fclinic-dashboard')).to.equal(true)
        expect(isUmamiExcludedPath('/ja-JP/login')).to.equal(true)
    })

    it('keeps public pages', () => {
        expect(isUmamiExcludedPath('/')).to.equal(false)
        expect(isUmamiExcludedPath('/search')).to.equal(false)
        expect(isUmamiExcludedPath('/ja-JP/clinic/tokyo/minato/some-clinic')).to.equal(false)
        expect(isUmamiExcludedPath('/clinic-dashboards')).to.equal(false)
        expect(isUmamiExcludedPath('/logins')).to.equal(false)
    })
})

describe('UMAMI_BEFORE_SEND_BOOTSTRAP', () => {
    it('drops pageviews and events from signed-in pages', () => {
        const hook = installedBeforeSend()
        expect(hook('pageview', { url: '/clinic-dashboard' })).to.equal(false)
        expect(hook('event', { url: 'https://www.findadoc.jp/ja-JP/clinic-dashboard/abc' })).to.equal(false)
        expect(hook('pageview', { url: '/ko-KR/dashboard?x=1' })).to.equal(false)
        expect(hook('pageview', { url: 'https://www.findadoc.jp/login?returnTo=%2Fclinic-dashboard' })).to.equal(false)
    })

    it('sends public pages unchanged', () => {
        const hook = installedBeforeSend()
        const payload = { url: 'https://www.findadoc.jp/ja-JP/search?lang=en' }
        expect(hook('pageview', payload)).to.equal(payload)
        expect(hook('event', { url: '/' })).to.deep.equal({ url: '/' })
    })
})

describe('COLOR_SCHEME_BOOTSTRAP', () => {
    it('is an inline IIFE that can run before hydration', () => {
        expect(COLOR_SCHEME_BOOTSTRAP).to.match(/^\(function \(\)/)
        expect(COLOR_SCHEME_BOOTSTRAP).to.include('localStorage.getItem(\'colorScheme\')')
    })
})

describe('entityDirectoryVitePlugins', () => {
    it('exposes the clinic, doctor, and city virtual modules', () => {
        expect(entityDirectoryVitePlugins().map(plugin => plugin.name))
            .to.deep.equal([
                'clinic-directory',
                'doctor-directory',
                'prerender-cities',
                'generated-prefecture-hubs',
                'generated-facet-paths',
                'directory-stats',
                'generated-directory-paths'
            ])
    })
})
