<template>
    <!-- Navigation progress only exists in the browser; the server render has nothing to load. -->
    <ClientOnly>
        <RouteLoading />
    </ClientOnly>
    <!-- Reads the new page title out after a client navigation; plugins/route-focus moves focus to <main>. -->
    <NuxtRouteAnnouncer />
    <NuxtLayout
        v-if="hostedClinicSlug !== undefined"
        name="clinic-landing"
    >
        <Suspense>
            <ClinicLanding :slug="hostedClinicSlug" />
        </Suspense>
    </NuxtLayout>
    <NuxtLayout v-else>
        <NuxtPage />
    </NuxtLayout>
    <!--
        Renders on the server as an empty viewport. The manager drops any toast
        fired during SSR, so this stays out of ClientOnly.
    -->
    <AppToast />
    <!--
        Client-only: the dialog reads $confirmationDialog, which is provided by a
        .client plugin and is therefore undefined during SSR. It has nothing to
        render server-side anyway — it only ever appears in response to a user
        action.
    -->
    <ClientOnly>
        <ConfirmationDialog />
    </ClientOnly>
    <!-- Reads the consent cookie and the browser time zone, so it only renders in the browser. -->
    <ClientOnly>
        <ConsentBanner />
    </ClientOnly>
</template>

<script setup lang="ts">
import { computed, onErrorCaptured, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { initializeGqlClient } from '@findadoc/web-base/utils/graphql'
import ClinicLanding from '~/components/clinic/ClinicLanding.vue'
import RouteLoading from '~/components/common/RouteLoading.vue'
import { useClinicLandingMode, useRequestHost } from '~/composables/useClinicLanding'
import { usePageNoindex } from '~/composables/usePageNoindex'
import {
    clinicLandingHostSlug,
    clinicLandingPath,
    clinicSubdomainUrl,
    isClinicHostPage,
    isClinicLandingPath,
    markClinicHostReady
} from '~/utils/clinicLanding'
import { isEntityRoute, pageDescriptionKeyForPath, pageMetaI18nKey, pageTitleKeyForPath } from '~/utils/pageTitles'
import {
    canonicalUrl,
    hreflangLinkTags,
    indexableLocaleCodes,
    isNoindexRoute,
    openGraphLocale,
    socialImageForPath
} from '~/utils/seo'
import { jsonLdScript, organizationJsonLd } from '~/utils/structuredData'
import { formatPageTitle, SITE_SOCIAL_IMAGE_HEIGHT, SITE_SOCIAL_IMAGE_WIDTH, SITE_TITLE } from '@findadoc/web-base/utils/site'
import { useHead, useRoute } from '#imports'

initializeGqlClient()

const route = useRoute()
const { t, locale } = useI18n()
const clinicMode = useClinicLandingMode()
const pageNoindex = usePageNoindex()
const { host, hostname } = useRequestHost()

// `{slug}.findadoc.jp/` and `/{locale}` on that host are the clinic. `/book` on
// that host bounces to the book app, `book.findadoc.jp/{facilityId}`. Other paths redirect.
const hostedClinicSlug = computed(() => {
    if (clinicMode === 'off' || !isClinicHostPage(route.path)) {
        return undefined
    }
    return clinicLandingHostSlug(hostname)
})

if (import.meta.client) {
    onMounted(markClinicHostReady)
    onErrorCaptured(() => {
        markClinicHostReady()
    })
}

const canonical = computed(() => {
    const slug = hostedClinicSlug.value
    if (slug !== undefined) {
        return clinicSubdomainUrl(slug, { localeCode: String(locale.value), requestHost: host })
    }
    return canonicalUrl(route.path)
})

// Titles live in PAGE_META_TITLE_ROUTES, not in each page, so a missing public
// route is a type/test failure instead of a forgotten useHead. Canonical, og:url,
// and noindex follow the same path so they cannot drift from the document title.
// Entity routes (`/clinic/…`, `/doctor/…`, `/tokyo`, `/tokyo/dentistry`) set their own title from the
// record — omitting `title` here lets that win instead of the brand-only fallback.
// The template function must be set at runtime: nuxt.config head is serialized
// into the app manifest, and functions declared there are silently dropped.
useHead(() => {
    // Unhead's meta and link inputs are discriminated unions. A shared
    // `{ name?: string, property?: string }` element is not assignable to any
    // member, so each tag keeps its own literal shape.
    const slug = hostedClinicSlug.value
    const seoPath = slug === undefined ? route.path : clinicLandingPath(slug)
    const noindex = isNoindexRoute(seoPath, route.query, clinicMode)
    const meta: Array<
      | {
          property: 'og:url' | 'og:title' | 'og:locale' | 'og:locale:alternate' | 'og:description' | 'og:image'
            | 'og:image:secure_url' | 'og:image:alt' | 'og:image:type' | 'og:image:width' | 'og:image:height'
          content: string
          key: string
      }
      | {
          name: 'robots' | 'description' | 'twitter:title' | 'twitter:description' | 'twitter:image' | 'twitter:image:alt'
          content: string
          key: string
      }
    > = [
        { property: 'og:url', content: canonical.value, key: 'og:url' },
        { property: 'og:locale', content: openGraphLocale(String(locale.value)), key: 'og:locale' }
    ]

    // A hosted clinic page exists only in the locales that clinic chose, so
    // ClinicLanding writes its own og:locale:alternate and hreflang tags.
    const clinicPage = slug !== undefined || isClinicLandingPath(route.path)
    for (const code of clinicPage ? [] : indexableLocaleCodes(route.path)) {
        if (code === locale.value) {
            continue
        }
        meta.push({
            property: 'og:locale:alternate',
            content: openGraphLocale(code),
            key: `og:locale:${code}`
        })
    }

    if (noindex) {
        meta.push({ name: 'robots', content: 'noindex', key: 'robots' })
    }

    // Clinic landings set their own share image, whose size we do not know. Every
    // other page gets a 1200×630 card. Declaring the size lets LinkedIn and Facebook
    // lay out the preview before they fetch the image.
    if (!clinicPage) {
        const image = socialImageForPath(route.path)
        const imageAlt = t(image.altKey, { site: SITE_TITLE })
        meta.push(
            { property: 'og:image', content: image.url, key: 'og:image' },
            { property: 'og:image:secure_url', content: image.url, key: 'og:image:secure_url' },
            { property: 'og:image:alt', content: imageAlt, key: 'og:image:alt' },
            { property: 'og:image:type', content: 'image/jpeg', key: 'og:image:type' },
            { property: 'og:image:width', content: String(SITE_SOCIAL_IMAGE_WIDTH), key: 'og:image:width' },
            { property: 'og:image:height', content: String(SITE_SOCIAL_IMAGE_HEIGHT), key: 'og:image:height' },
            { name: 'twitter:image', content: image.url, key: 'twitter:image' },
            { name: 'twitter:image:alt', content: imageAlt, key: 'twitter:image:alt' }
        )
    }

    // Entity routes set their own title from the record. Omitting `title` lets that
    // win. A public route with no catalog key still sends '' so the brand fallback applies.
    let title: string | undefined
    // Landings set their own title and share image. An empty catalog title here
    // would replace both with the brand-only fallback.
    if (slug === undefined && !isEntityRoute(route.path) && !isClinicLandingPath(route.path)) {
        const key = pageTitleKeyForPath(route.path)
        title = key ? t(pageMetaI18nKey(key)) : ''
        if (title) {
            // The same title the tab shows, so a shared link names the page, not only the brand.
            const sharedTitle = formatPageTitle(title)
            meta.push(
                { property: 'og:title', content: sharedTitle, key: 'og:title' },
                { name: 'twitter:title', content: sharedTitle, key: 'twitter:title' }
            )
        }
        const descriptionKey = pageDescriptionKeyForPath(route.path)
        if (descriptionKey) {
            const description = t(descriptionKey)
            meta.push(
                { name: 'description', content: description, key: 'description' },
                { property: 'og:description', content: description, key: 'og:description' },
                { name: 'twitter:description', content: description, key: 'twitter:description' }
            )
        }
    }

    return {
        htmlAttrs: { lang: String(locale.value) },
        ...(title !== undefined ? { title } : {}),
        titleTemplate: (title?: string) => formatPageTitle(title),
        link: [
            { rel: 'canonical' as const, href: canonical.value, key: 'canonical' },
            // noindex directory URLs are not in the hreflang cluster. A one-way
            // alternate from /zh-CN/clinic/… to /clinic/… would point at a page
            // that does not link back.
            ...(noindex || pageNoindex.value || clinicPage ? [] : hreflangLinkTags(route.path))
        ],
        meta,
        script: [jsonLdScript('ld-organization', organizationJsonLd())]
    }
})
</script>
