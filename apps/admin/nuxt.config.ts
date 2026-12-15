import i18nLocales from '@findadoc/web-base/i18n/localeList'
import { defineNuxtConfig } from 'nuxt/config'

/** Moderators and admins read and write English and Japanese only. */
const ADMIN_LOCALE_CODES = ['en-US', 'ja-JP']

/**
 * admin.findadoc.jp. A static single-page app on the shared layer: no page is prerendered with
 * data, nothing is indexed, and no analytics loads. The API checks every call; this app only
 * decides what to show.
 */
export default defineNuxtConfig({
    extends: ['@findadoc/web-base'],
    modules: ['./modules/externalInlineScripts'],
    ssr: false,
    app: {
        head: {
            meta: [{ name: 'robots', content: 'noindex, nofollow' }]
        }
    },
    runtimeConfig: {
        public: {
            // The admin app's own Auth0 application. Not a secret: it ships to the browser.
            auth0ClientId: process.env.NUXT_PUBLIC_AUTH0_CLIENT_ID ?? ''
        }
    },
    devServer: {
        port: 3001
    },
    experimental: {
        // An import map is an inline script the admin CSP blocks, and it cannot move to a file.
        entryImportMap: false
    },
    compatibilityDate: '2025-01-17',
    i18n: {
        locales: i18nLocales.filter(locale => ADMIN_LOCALE_CODES.includes(locale.code)),
        strategy: 'no_prefix',
        detectBrowserLanguage: {
            useCookie: false,
            fallbackLocale: 'en-US'
        }
    }
})
