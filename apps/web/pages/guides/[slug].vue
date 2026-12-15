<template>
    <article
        data-testid="guide-page"
        class="page-section"
        :lang="bodyLocale"
    >
        <div class="page-container-narrow flex flex-col gap-8">
            <BreadcrumbNav :items="crumbs" />

            <header class="flex flex-col gap-3">
                <h1 class="page-title-sm">
                    {{ body.title }}
                </h1>
                <p class="text-lg text-primary-text-muted">
                    {{ body.description }}
                </p>
                <p
                    class="m-0 text-sm text-primary-text-muted"
                    data-testid="guide-review"
                >
                    {{ reviewLine }}
                </p>
            </header>

            <p
                class="card m-0 p-5 text-primary-text"
                role="note"
                data-testid="guide-disclaimer"
            >
                {{ t('guidePage.disclaimer') }}
            </p>

            <section
                v-for="section in body.sections"
                :key="section.heading"
                class="flex flex-col gap-3"
            >
                <h2 class="text-xl font-bold text-primary-text">
                    {{ section.heading }}
                </h2>
                <p
                    v-for="paragraph in section.paragraphs"
                    :key="paragraph"
                    class="m-0 text-primary-text"
                >
                    {{ paragraph }}
                </p>
                <ul
                    v-if="section.items?.length"
                    class="m-0 flex list-disc flex-col gap-2 pl-5 text-primary-text"
                >
                    <li
                        v-for="item in section.items"
                        :key="item"
                    >
                        {{ item }}
                    </li>
                </ul>
            </section>

            <HubRelatedFacets
                :heading="t('guidePage.relatedHeading')"
                :items="relatedItems"
                test-id="guide-related"
            />

            <section
                v-if="sources.length"
                class="flex flex-col gap-3"
            >
                <h2 class="text-xl font-bold text-primary-text">
                    {{ t('guidePage.sourcesHeading') }}
                </h2>
                <ul class="m-0 flex list-none flex-col gap-1 p-0">
                    <li
                        v-for="source in sources"
                        :key="source.url"
                    >
                        <a
                            :href="source.url"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="link inline-flex min-h-11 items-center"
                        >{{ source.label }}<span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span></a>
                    </li>
                </ul>
            </section>
        </div>
    </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { createError, useHead, useRoute } from '#imports'
import { slugifySegment } from '@findadoc/web-base/utils/clinicPath'
import { breadcrumbListJsonLd, jsonLdScript, medicalWebPageJsonLd } from '~/utils/structuredData'
import { findPublishedGuide, guideBodyFor, guidePath } from '~/utils/guides'
import { formatPageTitle, headingDocumentTitle } from '@findadoc/web-base/utils/site'

const route = useRoute()
const { t, locale } = useI18n()

const guide = findPublishedGuide(slugifySegment(String(route.params.slug ?? '')))

// Only a reviewed guide written in every hub locale is a page; a draft is a real 404.
if (!guide?.review) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const review = guide.review
const path = guidePath(guide.slug)
const body = computed(() => guideBodyFor(guide, locale.value))
const bodyLocale = computed(() => (guide.bodies[locale.value as keyof typeof guide.bodies] ? locale.value : 'en-US'))

// Only https links are rendered (AGENTS.md: Web and HTTP).
const sources = computed(() => body.value.sources.filter(source => {
    try {
        return new URL(source.url).protocol === 'https:'
    } catch {
        return false
    }
}))
const relatedItems = computed(() => body.value.related.map(link => ({ path: link.path, label: link.label })))

const reviewedDate = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'long', timeZone: 'Asia/Tokyo' })
    .format(new Date(`${review.lastReviewed}T00:00:00+09:00`)))
const reviewLine = computed(() => t('guidePage.reviewed', {
    reviewer: review.reviewer,
    role: review.reviewerRole,
    date: reviewedDate.value
}))
const crumbs = computed(() => [
    { label: t('breadcrumbs.home'), to: '/' },
    { label: body.value.title }
])

const documentTitle = computed(() => headingDocumentTitle(body.value.title))
const brandedTitle = computed(() => formatPageTitle(documentTitle.value))

useHead({
    title: documentTitle,
    meta: computed(() => [
        { name: 'description', content: body.value.description, key: 'description' },
        { property: 'og:title', content: brandedTitle.value, key: 'og:title' },
        { property: 'og:description', content: body.value.description, key: 'og:description' },
        { name: 'twitter:title', content: brandedTitle.value, key: 'twitter:title' },
        { name: 'twitter:description', content: body.value.description, key: 'twitter:description' }
    ]),
    script: computed(() => [
        jsonLdScript('ld-breadcrumb', breadcrumbListJsonLd(crumbs.value, path, locale.value)),
        jsonLdScript('ld-medical-web-page', medicalWebPageJsonLd({
            title: body.value.title,
            description: body.value.description,
            path,
            localeCode: locale.value,
            reviewer: review.reviewer,
            reviewerRole: review.reviewerRole,
            lastReviewed: review.lastReviewed
        }))
    ])
})
</script>
