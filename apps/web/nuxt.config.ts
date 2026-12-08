import { defineNuxtConfig } from 'nuxt/config'
import i18nLocales from '@findadoc/web-base/i18n/localeList'
import { VIEWPORT_BREAKPOINTS, VIEWPORT_FALLBACK_BREAKPOINT } from './utils/viewport'
import { withLocaleVariants } from './utils/localePath'
import { withDirectoryLocaleVariants } from './utils/directoryLocales'
import { guidePath, publishedGuides } from './utils/guides'
import { applyPublishedClinicSites } from './utils/nuxt/clinicSitePrerender'
import { publicSitemapUrls, SITEMAP_EXCLUDE } from './utils/sitemap'
import {
    SITE_DEFAULT_TITLE,
    SITE_DESCRIPTION,
    SITE_ORIGIN,
    SITE_SOCIAL_IMAGE,
    SITE_SOCIAL_IMAGE_ALT,
    SITE_TITLE
} from './utils/site'
import { umamiScript } from './utils/nuxt/appHead'
import { consentBootstrapScript } from './utils/consent'
import { CLINIC_HOST_BOOTSTRAP, CLINIC_LANDING_MODE, CLINIC_PREVIEW_SHELL_SLUGS } from './utils/clinicLanding'
import { writeClinicPreviewShells } from './utils/nuxt/clinicPreviewShell'
import { writeUmamiProxyRedirects } from './utils/nuxt/umamiProxy'
import { writeSearchDirectorySnapshot } from './utils/nuxt/searchDirectorySnapshot'
import { isPrimaryPrerenderShard, prerenderShardFromEnv } from './utils/prerenderShard'
import {
    applyEntityDirectoryToNitro,
    applyEntityDirectoryToNuxt,
    entityDirectoryForGenerate,
    entityDirectoryVitePlugins
} from './utils/nuxt/entityDirectoryGenerate'

// Google tag ids for production builds: Ads always, Analytics only with ENABLE_GOOGLE_ANALYTICS.
// They load only after the visitor accepts (utils/consent.ts). Dev builds have none.
// Shard 0 of a split prerender writes the pages and files every build has once (#21).
const PRIMARY_PRERENDER_SHARD = isPrimaryPrerenderShard(prerenderShardFromEnv())

const GOOGLE_TAG_IDS = process.env.NODE_ENV === 'production'
    ? ['AW-18541704359', ...(process.env.ENABLE_GOOGLE_ANALYTICS === 'true' ? ['G-T0RE9B3PRG'] : [])]
    : []

export default defineNuxtConfig({

    /*
     * The shards of one split prerender share a build id. With a random id each, a page from one
     * shard would find another shard's `_nuxt/builds/latest.json` and reload on every navigation.
     * Unset, Nuxt picks a random id as before.
     */
    buildId: process.env.NUXT_BUILD_ID?.trim() || undefined,
    // Theme, fonts, i18n setup, the GraphQL client, Sentry, and shared components.
    extends: ['@findadoc/web-base'],
    modules: [
        '@nuxtjs/sitemap',
        'nuxt-viewport',
        'nuxt-svgo',
        '@nuxt/test-utils/module',
        '@nuxtjs/storybook'
    ],

    // Plugins to run before rendering page: https://go.nuxtjs.dev/config-plugins
    plugins: [],
    ssr: true,

    // Auto import components: https://nuxt.com/docs/guide/directory-structure/components#component-names
    components: [
        {
            path: '~/components',
            pathPrefix: false
        }
    ],
    app: {
    // Global page headers: https://nuxt.com/docs/getting-started/seo-meta
        head: {
            // Descriptive titles come from PAGE_META_TITLE_ROUTES via app.vue, which also
            // wraps them with the brand. Untitled routes fall back to the brand alone.
            // This default is what the SPA shell (/login, /book) shows a crawler.
            title: SITE_DEFAULT_TITLE,
            // `lang` is set per locale in app.vue. A hardcoded `en` here wins over
            // that and marks Japanese pages as English.
            meta: [
                {
                    name: 'google-site-verification',
                    content: '-iHcqQwxR-wiZU6Y4BKtcn79tUZJAcyWXJt7w7iobpY'
                },
                { charset: 'utf-8' },
                { name: 'viewport', content: 'width=device-width, initial-scale=1' },
                { name: 'description', content: SITE_DESCRIPTION },
                { name: 'color-scheme', content: 'light dark' },
                { name: 'theme-color', content: '#F7FAFB', media: '(prefers-color-scheme: light)' },
                { name: 'theme-color', content: '#101617', media: '(prefers-color-scheme: dark)' },
                { name: 'format-detection', content: 'telephone=no' },
                {
                    name: 'twitter:card',
                    content: 'summary_large_image'
                },
                {
                    name: 'twitter:title',
                    content: SITE_TITLE,
                    key: 'twitter:title'
                },
                {
                    name: 'twitter:description',
                    content: SITE_DESCRIPTION,
                    key: 'twitter:description'
                },
                {
                    name: 'twitter:image',
                    content: SITE_SOCIAL_IMAGE,
                    key: 'twitter:image'
                },
                {
                    name: 'twitter:image:alt',
                    content: SITE_SOCIAL_IMAGE_ALT,
                    key: 'twitter:image:alt'
                },
                {
                    property: 'og:type',
                    content: 'website'
                },
                {
                    property: 'og:site_name',
                    content: SITE_TITLE
                },
                {
                    property: 'og:title',
                    content: SITE_TITLE,
                    key: 'og:title'
                },
                {
                    property: 'og:description',
                    content: SITE_DESCRIPTION,
                    key: 'og:description'
                },
                {
                    property: 'og:image',
                    content: SITE_SOCIAL_IMAGE,
                    key: 'og:image'
                },
                {
                    property: 'og:image:secure_url',
                    content: SITE_SOCIAL_IMAGE,
                    key: 'og:image:secure_url'
                },
                {
                    property: 'og:image:alt',
                    content: SITE_SOCIAL_IMAGE_ALT,
                    key: 'og:image:alt'
                }
            ],
            link: [
                { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
                // iOS home screens and some link previews do not read an SVG icon.
                { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' }
            ],
            script: [
                { innerHTML: CLINIC_HOST_BOOTSTRAP, tagPosition: 'head' },
                // Every Google consent signal starts denied. It loads nothing.
                { innerHTML: consentBootstrapScript(), tagPosition: 'head' },
                ...umamiScript()
            ]
        }
    },

    site: {
        url: SITE_ORIGIN,
        name: SITE_TITLE
    },

    runtimeConfig: {
        // The generate-time directory and city list are bundled modules (#clinic-directory,
        // #doctor-directory, #prerender-cities), not runtime config. Nitro deep-copies runtime
        // config for every request, so a directory here made each prerendered route slower (#21).
        public: {
            // Loaded only after consent (plugins/google-tag.client.ts, composables/useConsent.ts).
            googleTagIds: GOOGLE_TAG_IDS,

            GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY,

            NUXT_PUBLIC_LOAD_STORES: process.env.NUXT_PUBLIC_LOAD_STORES,

            onlineClinic: CLINIC_LANDING_MODE
        }
    },

    // Public directory pages are prerendered (keeps the static Amplify generate model).
    // Authenticated surfaces stay SPA. ISR would need a server runtime — see #1787.
    // Non-prerendered app routes (e.g. /u/*) are SPA-rewritten in public/_redirects — see #1785.
    routeRules: {
        '/': { prerender: true },
        '/about': { prerender: true },
        '/terms': { prerender: true },
        '/privacypolicy': { prerender: true },
        '/submit': { prerender: true },
        '/npo': { prerender: true },
        '/insurance': { prerender: true },
        '/contact': { prerender: true },
        /*
         * /search is prerendered in every locale for its head: the title, description, lang,
         * canonical, and hreflang of that language. The filters and results render in the
         * browser only (`<ClientOnly>` in pages/search.vue), because they come from the query
         * string, so the static HTML never shows an empty result list.
         * Clinic URLs (`/clinic/…`, #1789), doctor URLs (`/doctor/…`, #1790),
         * geography hubs (`/tokyo`, #1791), and specialty/language facets
         * (`/tokyo/dentistry`, `/tokyo/english-speaking`, #1792) are the
         * indexable directory pages; they are listed for generate in the
         * nitro:config hook, not here, so unknown IDs and locations stay a real 404.
         */
        '/login': { ssr: false },
        '/my-page': { ssr: false },
        '/my-page/**': { ssr: false },
        // Booking loads the form from the API for a clinic id/host. No static HTML.
        '/book': { ssr: false },
        '/book/**': { ssr: false },
        // prefix_except_default: the same SPA surfaces under /ja-JP/login and so on.
        '/:locale/login': { ssr: false },
        '/:locale/my-page': { ssr: false },
        '/:locale/my-page/**': { ssr: false },
        '/:locale/book': { ssr: false },
        '/:locale/book/**': { ssr: false }
        // `/clinic/:slug` is not `ssr: false`. Nuxt treats that rule as covering
        // `/clinic/{prefecture}/{city}/{slug}` and stubs the directory page, so
        // generate writes an empty shell. Preview landings stay off the prerender
        // list. Generate copies the app shell to `{slug}.html`. Amplify's
        // catch-all serves that file. There is no `/clinic/*` rewrite.
    },
    // No client source maps: nothing uploads them to Sentry, and a published map serves the full client source.
    sourcemap: {
        client: false
    },

    /*
     * The last Amplify rule (`siteRules` in infra/lib/webStack.ts) serves `/404.html` for unknown paths. Without this,
     * Nuxt writes that file as an empty SPA shell, so the not-found page only
     * appears after JS boots (and /404 nested the error layout inside the
     * default chrome). error.vue is SSR'd into 404.html at generate time.
     */
    experimental: {
        prerenderErrorPages: true
    },
    compatibilityDate: '2025-01-17',

    nitro: {
        prerender: {
            // Explicit route list only. Crawling localized homepages would queue
            // every clinic and hub. Directory HTML is limited to English and
            // Japanese in entityDirectoryGenerate. The generate step stays under Amplify's time limit.
            crawlLinks: false,
            // Clinic, doctor, hub, and facet HTML is filled from the generate-time
            // directory cache, not live facility(id)/healthcareProfessional(id) calls.
            concurrency: 8,
            routes: [
                ...withLocaleVariants([
                    '/', '/about', '/terms', '/privacypolicy', '/submit', '/npo', '/insurance', '/contact', '/search'
                ]),
                // Published guides only, in the hub locales (#373).
                ...withDirectoryLocaleVariants(publishedGuides().map(guide => guidePath(guide.slug))),
                '/sitemap.xml'
            ],
            /*
             * `about.html`, not `about/index.html`. A subfolder index 301s `/about` →
             * `/about/` while sitemap locs and `canonicalUrl()` are slashless. That
             * loop is GSC "Page with redirect" + "Alternate page with proper
             * canonical". An explicit `prerender` block would otherwise fall back
             * to Nitro's default true. See tests/vitest/unit/seo.spec.ts.
             */
            autoSubfolderIndex: false
        }
    },

    vite: {
        server: {
            // `{slug}.localhost` is the local clinic hostname. Browsers resolve it
            // to loopback. `.findadoc.jp` is the same host once DNS points here.
            allowedHosts: ['.localhost', '.findadoc.jp']
        },
        plugins: [...entityDirectoryVitePlugins()]
    },
    telemetry: false,

    hooks: {
        async ready() {
            await applyEntityDirectoryToNuxt()
        },
        async 'nitro:config'(nitroConfig) {
            await applyEntityDirectoryToNitro(nitroConfig)
            if (PRIMARY_PRERENDER_SHARD) {
                await applyPublishedClinicSites(nitroConfig)
            }
        },
        'nitro:init'(nitro) {
            // Generate is static, so the proxy destinations have to be baked into
            // the publish dir. Dev never has the env vars in the browser tag.
            nitro.hooks.hook('close', async () => {
                if (!PRIMARY_PRERENDER_SHARD) {
                    return
                }
                const publicDir = nitro.options.output.publicDir
                await writeUmamiProxyRedirects(publicDir)
                for (const slug of CLINIC_PREVIEW_SHELL_SLUGS) {
                    await writeClinicPreviewShells(publicDir, slug)
                }
                // The directory this build already fetched, for /search to show at once (#242).
                await writeSearchDirectorySnapshot(publicDir, (await entityDirectoryForGenerate())?.rows)
            })
        }
    },
    i18n: {
        // The layer brings the shared messages and the vue-i18n config. The site's own messages
        // load from its `i18n/locales` for the same locale list.
        strategy: 'prefix_except_default',
        locales: i18nLocales,
        defaultLocale: 'en-US',
        langDir: 'locales',
        baseUrl: SITE_ORIGIN,
        // Only `/` follows the cookie or Accept-Language. A direct /about or
        // /ja-JP/about stays put. Crawlers are stripped of both signals in
        // server/middleware/i18n-crawler.ts so `/` is never a 302 for them.
        detectBrowserLanguage: {
            useCookie: true,
            cookieKey: 'i18n_redirected',
            cookieSecure: true,
            redirectOn: 'root',
            fallbackLocale: 'en-US',
            alwaysRedirect: false
        }
    },
    sitemap: {
        // Alternates are attached in publicSitemapUrls / the directory source.
        // Leaving autoI18n on would split this into a sitemap index and change
        // the URL robots.txt publishes.
        autoI18n: false,
        excludeAppSources: true,
        exclude: [...SITEMAP_EXCLUDE],
        urls: publicSitemapUrls(),
        sources: ['/api/__sitemap__/directory', '/api/__sitemap__/clinic-sites'],
        // Google's per-file cap. Locale × entity stays under this, so /sitemap.xml
        // remains the single file robots.txt names.
        defaultSitemapsChunkSize: 50000,
        discoverImages: false,
        discoverVideos: false
    },

    storybook: {
        host: 'http://localhost',
        port: 6006,
        enabled: !!process.env.NUXT_STORYBOOK
    },

    svgo: {
        defaultImport: 'component'
    },
    viewport: {
        breakpoints: { ...VIEWPORT_BREAKPOINTS },

        // No cookie: the site is prerendered, so no server reads it, and the privacy policy names only
        // the language and cookie-choice cookies. The breakpoint comes from media queries in the browser.
        cookie: {
            name: ''
        },

        defaultBreakpoints: {
            desktop: 'desktop',
            mobile: 'mobile',
            tablet: 'tablet'
        },

        fallbackBreakpoint: VIEWPORT_FALLBACK_BREAKPOINT
    }
})
