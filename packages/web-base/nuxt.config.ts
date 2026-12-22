import { createResolver } from '@nuxt/kit'
import tailwindcss from '@tailwindcss/vite'
import { defineNuxtConfig } from 'nuxt/config'
import { COLOR_SCHEME_BOOTSTRAP } from './utils/colorSchemeBootstrap'
import i18nLocales from './i18n/localeList'
import { CLINIC_LANDING_MODE } from './utils/clinicPreview'

const { resolve } = createResolver(import.meta.url)

/**
 * The layer every Find a Doc web app extends. It holds what every app needs: the theme and
 * fonts, i18n with the shared messages, the GraphQL client, vue-query, Sentry, toasts, and the
 * confirmation dialog. Sign-in, analytics, and consent are not here; an app opts into them.
 */
export default defineNuxtConfig({
    modules: [
        '@nuxtjs/i18n',
        '@pinia/nuxt',
        '@nuxt/eslint',
        'nuxt-svgo'
    ],
    components: [
        {
            path: resolve('./components'),
            pathPrefix: false
        }
    ],
    app: {
        head: {
            // Applies a stored dark or light choice before first paint.
            script: [{ innerHTML: COLOR_SCHEME_BOOTSTRAP, tagPosition: 'head' }]
        }
    },
    css: [
        /*
         * Brand families are self-hosted, subsetted woff2 from @fontsource. Each file
         * declares one @font-face per unicode-range subset, so a Latin-only visitor fetches
         * ~15 KB per weight of Noto Sans and never downloads the CJK chunks of Noto Sans JP or KR.
         */
        '@fontsource/noto-sans/400.css',
        // 500 is loaded because `font-medium` is used across the nav and cards; without the
        // face the browser silently substitutes 400 and the weight has no effect.
        '@fontsource/noto-sans/500.css',
        '@fontsource/noto-sans/600.css',
        '@fontsource/noto-sans/700.css',
        '@fontsource/noto-sans-jp/400.css',
        '@fontsource/noto-sans-jp/700.css',
        '@fontsource/noto-sans-kr/400.css',
        '@fontsource/noto-sans-kr/700.css',
        resolve('./assets/css/tailwind.css')
    ],
    runtimeConfig: {
        public: {
            isTestingMode: process.env.NUXT_IS_TESTING_MODE,
            NUXT_USE_LOCAL_API: process.env.NUXT_USE_LOCAL_API,
            // The clinic preview gate (utils/clinicPreview.ts), the same in every app.
            onlineClinic: CLINIC_LANDING_MODE,
            sentry: {
                dsn: process.env.NUXT_PUBLIC_SENTRY_DSN,
                environment: process.env.NUXT_PUBLIC_SENTRY_ENVIRONMENT,
                tracesSampleRate: process.env.NUXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE
            }
        }
    },
    // The layer ships TypeScript and Vue source, so the server build bundles it too.
    build: {
        transpile: ['@findadoc/graphql', '@findadoc/utils', '@findadoc/web-base']
    },
    compatibilityDate: '2025-01-17',
    vite: {
        plugins: [tailwindcss()]
    },
    telemetry: false,
    eslint: {
        config: {
            stylistic: true
        }
    },
    /*
     * Shared messages (common, toast, theme, unsaved changes) for every site locale. An app adds
     * its own messages in its own `i18n/locales`; the two merge per locale. `checkLocaleKeys.js`
     * keeps each top-level group in one place.
     */
    i18n: {
        locales: i18nLocales,
        defaultLocale: 'en-US',
        langDir: 'locales',
        vueI18n: './i18n.config.ts'
    },
    // `import Icon from '...svg'` is a Vue component.
    svgo: {
        defaultImport: 'component'
    }
})
