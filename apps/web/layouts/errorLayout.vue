<template>
    <div class="flex min-h-dvh w-full flex-col bg-primary-bg font-sans text-primary-text">
        <SkipLink />
        <TopNav class="shrink-0" />

        <main
            :id="MAIN_CONTENT_ID"
            tabindex="-1"
            class="page-section flex flex-1 items-center focus:outline-none"
        >
            <div
                class="page-container flex flex-col items-center gap-8 text-center
                       landscape:flex-row landscape:justify-between landscape:text-left"
            >
                <div class="flex max-w-xl flex-col gap-4">
                    <h1 class="page-title">
                        {{ t('errorPage.title') }}
                    </h1>
                    <p class="text-lg text-primary-text-muted">
                        {{ t('errorPage.description') }}
                    </p>
                    <div class="mt-2 flex flex-wrap justify-center gap-3 landscape:justify-start">
                        <a
                            href="/"
                            class="btn btn-primary"
                            @click="track('Not found escaped', { to: 'home' })"
                        >
                            {{ t('errorPage.returnHome') }}
                        </a>
                        <NuxtLink
                            to="/search"
                            class="btn btn-secondary"
                            @click="track('Not found escaped', { to: 'search' })"
                        >
                            {{ t('topNav.search') }}
                        </NuxtLink>
                        <a
                            href="/sitemap.xml"
                            class="btn btn-ghost"
                        >
                            {{ t('errorPage.sitemap') }}
                        </a>
                        <a
                            href="/llms.txt"
                            class="btn btn-ghost"
                        >
                            {{ t('errorPage.guide') }}
                        </a>
                    </div>
                    <p class="text-primary-text-muted">
                        {{ t('errorPage.recovery') }}
                    </p>
                </div>
                <img
                    :src="illustration"
                    alt=""
                    width="1024"
                    height="1536"
                    loading="lazy"
                    decoding="async"
                    class="h-auto w-48 shrink-0 landscape:w-64"
                >
            </div>
        </main>

        <Footer class="shrink-0" />
    </div>
</template>

<script lang="ts" setup>
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useHead } from '#imports'
import { useUmami } from '~/composables/useUmamiTracking'
import { notFoundArea } from '~/utils/analyticsEvents'
import { markClinicHostReady } from '~/utils/clinicLanding'
import { MAIN_CONTENT_ID } from '~/utils/mainContent'
import { formatPageTitle } from '@findadoc/web-base/utils/site'

const { t, locale } = useI18n()
const { track } = useUmami()

// Bound rather than static so the compiler leaves the public URL alone.
const illustration = '/illustrations/characters-sachi-questioning.svg'

// error.vue renders in place of app.vue, so app.vue's noindex, `lang`, title, and description never
// run on the prerendered 404.html. They live here so that file carries them before JavaScript runs.
// The keys match app.vue, so each tag replaces the English default instead of adding a second one.
useHead({
    htmlAttrs: { lang: () => String(locale.value) },
    title: () => formatPageTitle(t('errorPage.title')),
    meta: [
        { name: 'robots', content: 'noindex', key: 'robots' },
        { name: 'description', content: () => t('errorPage.description'), key: 'description' },
        { property: 'og:description', content: () => t('errorPage.description'), key: 'og:description' },
        { name: 'twitter:description', content: () => t('errorPage.description'), key: 'twitter:description' }
    ]
})

onMounted(() => {
    markClinicHostReady()
    track('Not found', { area: notFoundArea(window.location.pathname) })
})
</script>
