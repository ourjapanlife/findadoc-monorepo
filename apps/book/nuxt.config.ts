import i18nLocales from '@findadoc/web-base/i18n/localeList'
import { defineNuxtConfig } from 'nuxt/config'

/**
 * book.findadoc.jp, Find a Doc Book: where a patient books a visit and manages it from the link in
 * their email. A static single-page app on the shared layer: nothing is prerendered with data,
 * nothing is indexed, nobody signs in, and no analytics loads. The API checks every call.
 */
export default defineNuxtConfig({
    extends: ['@findadoc/web-base'],
    modules: ['@findadoc/web-base/nuxt/externalInlineScripts', '@nuxt/test-utils/module'],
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
        port: 3003
    },
    experimental: {
        // An import map is an inline script the book CSP blocks, and it cannot move to a file.
        entryImportMap: false
    },
    compatibilityDate: '2025-01-17',
    i18n: {
        // Every site language, with the site's prefixes: booking emails link `/{locale}/manage`.
        // The list is declared here too, or the module never loads this app's own `i18n/locales`.
        locales: i18nLocales,
        strategy: 'prefix_except_default',
        defaultLocale: 'en-US',
        detectBrowserLanguage: false
    }
})
