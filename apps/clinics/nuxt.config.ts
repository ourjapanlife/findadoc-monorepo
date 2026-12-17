import i18nLocales from '@findadoc/web-base/i18n/localeList'
import { defineNuxtConfig } from 'nuxt/config'

/**
 * clinics.findadoc.jp, Find a Doc for Clinics: the booking dashboard for clinic owners and staff.
 * A static single-page app on the shared layer: nothing is prerendered with data, nothing is
 * indexed, and no analytics loads. The API checks every call; this app only decides what to show.
 */
export default defineNuxtConfig({
    extends: ['@findadoc/web-base'],
    modules: ['@findadoc/web-base/nuxt/externalInlineScripts'],
    ssr: false,
    components: [{ path: '~/components', pathPrefix: false }],
    app: {
        head: {
            meta: [{ name: 'robots', content: 'noindex, nofollow' }],
            link: [
                { rel: 'icon', href: '/favicon.ico', sizes: '48x48' },
                { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
                { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }
            ]
        }
    },
    devServer: {
        port: 3002
    },
    experimental: {
        // An import map is an inline script the clinics CSP blocks, and it cannot move to a file.
        entryImportMap: false
    },
    compatibilityDate: '2025-01-17',
    i18n: {
        // Every site language, as the dashboard had on findadoc.jp. Paths carry no locale: the
        // language picker's choice is kept in a cookie. The list is declared here too, or the
        // module never loads this app's own `i18n/locales`.
        locales: i18nLocales,
        strategy: 'no_prefix',
        detectBrowserLanguage: {
            useCookie: true,
            cookieKey: 'findadoc_clinics_locale',
            fallbackLocale: 'en-US'
        }
    }
})
