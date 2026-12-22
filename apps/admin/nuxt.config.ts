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
    modules: ['@findadoc/web-base/nuxt/externalInlineScripts'],
    ssr: false,
    // Moderation components are named without their folder (`<ModTopbar />`), as on the site.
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
        port: 3001
    },
    experimental: {
        // An import map is an inline script the admin CSP blocks, and it cannot move to a file.
        entryImportMap: false
    },
    compatibilityDate: '2025-01-17',
    i18n: {
        locales: i18nLocales.filter(locale => ADMIN_LOCALE_CODES.includes(locale.code)),
        // The layer adds every site locale; this trims the merged list.
        bundle: { onlyLocales: ADMIN_LOCALE_CODES },
        strategy: 'no_prefix',
        detectBrowserLanguage: {
            useCookie: false,
            fallbackLocale: 'en-US'
        }
    }
})
