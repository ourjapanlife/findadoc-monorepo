<template>
    <div
        id="index"
        data-testid="home-page"
        class="w-full bg-primary-bg"
    >
        <!-- Hero -->
        <section class="page-section py-12 landscape:py-16">
            <div
                class="page-container flex flex-col gap-8 landscape:flex-row landscape:items-center landscape:gap-12"
            >
                <div class="flex min-w-0 flex-col gap-5 landscape:max-w-xl landscape:flex-1">
                    <h1
                        data-testid="home-heading"
                        class="page-title"
                    >
                        {{ t('home.heroHeading') }}
                    </h1>
                    <p class="text-lg text-primary-text-muted landscape:text-xl">
                        {{ t('home.heroLead') }}
                    </p>
                    <HomeSearchEntry class="mt-1" />
                </div>
                <!--
                    An <img>, not an inline SVG component: the illustration is 127 KB even after
                    svgo, and inlining it put that in every prerendered page's HTML on the
                    critical path. As a file it is cached once and never blocks the text.
                    Bound rather than static so the compiler leaves the public URL alone.
                -->
                <img
                    :src="heroIllustration"
                    :alt="t('home.heroImageAlt')"
                    width="1536"
                    height="1024"
                    fetchpriority="high"
                    decoding="async"
                    class="h-auto w-full min-w-0 self-center landscape:max-w-lg landscape:flex-1"
                >
            </div>
        </section>

        <!-- Browse by need -->
        <section class="page-section border-y border-accent-bg bg-secondary-bg">
            <div class="page-container flex flex-col gap-2">
                <h2 class="section-heading">
                    {{ t('home.browseNeedHeading') }}
                </h2>
                <p class="section-lead">
                    {{ t('home.browseNeedLead') }}
                </p>
                <ul class="mt-5 grid list-none grid-cols-2 gap-3 p-0 landscape:grid-cols-4">
                    <li
                        v-for="category in categories"
                        :key="category.code"
                    >
                        <NuxtLink
                            :to="linkRoute(categoryLink(category.code))"
                            :data-testid="`home-category-${category.code}`"
                            class="flex h-full min-h-16 items-center rounded-xl border border-accent-bg bg-primary-bg
                                   px-4 py-3 font-semibold text-primary-text transition-colors
                                   hover:border-primary hover:bg-primary/5"
                            @click="track('Browse clicked', { kind: 'specialty' })"
                        >
                            {{ category.displayText }}
                        </NuxtLink>
                    </li>
                </ul>
            </div>
        </section>

        <!-- Browse by area -->
        <section class="page-section">
            <div class="page-container flex flex-col gap-2">
                <h2 class="section-heading">
                    {{ t('home.browseAreaHeading') }}
                </h2>
                <p class="section-lead">
                    {{ t('home.browseAreaLead') }}
                </p>
                <ul class="mt-5 flex list-none flex-wrap gap-2.5 p-0">
                    <li
                        v-for="prefecture in prefectures"
                        :key="prefecture.name"
                    >
                        <NuxtLink
                            :to="linkRoute(areaLink(prefecture))"
                            :data-testid="`home-prefecture-${prefecture.name}`"
                            class="chip h-11 px-4 transition-colors hover:border-primary hover:bg-primary/5"
                            @click="track('Browse clicked', { kind: 'prefecture' })"
                        >
                            {{ prefectureLabel(prefecture) }}
                        </NuxtLink>
                    </li>
                    <li>
                        <NuxtLink
                            :to="linkTo('/search')"
                            class="link inline-flex h-11 items-center px-2"
                            @click="track('Browse clicked', { kind: 'all' })"
                        >
                            {{ t('home.browseAreaAll') }}
                        </NuxtLink>
                    </li>
                </ul>

                <!-- Indexable filtered pages, not noindex filtered searches. -->
                <div
                    v-if="popularLinks.length"
                    class="mt-6 flex flex-col gap-2"
                >
                    <h3 class="m-0 text-sm font-semibold text-primary-text-muted">
                        {{ t('home.popularHeading') }}
                    </h3>
                    <ul
                        data-testid="home-popular"
                        class="m-0 flex list-none flex-wrap gap-2 p-0"
                    >
                        <li
                            v-for="link in popularLinks"
                            :key="link.path"
                        >
                            <NuxtLink
                                :to="linkTo(link.path)"
                                :data-testid="`home-popular-${link.path.slice(1).replace('/', '-')}`"
                                class="chip h-auto min-h-9 max-w-full px-3 py-1 text-sm whitespace-normal transition-colors
                                       hover:border-primary hover:bg-primary/5"
                                @click="track('Browse clicked', { kind: 'popular' })"
                            >
                                {{ popularLabel(link) }}
                            </NuxtLink>
                        </li>
                    </ul>
                </div>

                <!-- Every prefecture hub, so each is a link from the homepage. -->
                <div
                    v-if="allHubPrefectures.length"
                    class="mt-6 flex flex-col gap-2"
                >
                    <h3 class="m-0 text-sm font-semibold text-primary-text-muted">
                        {{ t('home.allPrefecturesHeading') }}
                    </h3>
                    <ul
                        data-testid="home-all-prefectures"
                        class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-sm"
                    >
                        <li
                            v-for="prefecture in allHubPrefectures"
                            :key="prefecture.name"
                        >
                            <NuxtLink
                                :to="linkRoute(areaLink(prefecture))"
                                class="link"
                                @click="track('Browse clicked', { kind: 'prefecture' })"
                            >
                                {{ prefectureLabel(prefecture) }}
                            </NuxtLink>
                        </li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- How it works -->
        <section class="page-section border-y border-accent-bg bg-secondary-bg">
            <div class="page-container flex flex-col gap-6">
                <h2 class="section-heading">
                    {{ t('home.howHeading') }}
                </h2>
                <ol class="m-0 grid list-none grid-cols-1 gap-6 p-0 landscape:grid-cols-3">
                    <li
                        v-for="step in steps"
                        :key="step.number"
                        class="flex flex-col gap-2"
                    >
                        <span
                            class="flex size-9 items-center justify-center rounded-full bg-primary
                                   font-bold text-primary-text-inverted"
                            aria-hidden="true"
                        >{{ step.number }}</span>
                        <h3 class="text-lg font-semibold text-primary-text">
                            {{ step.title }}
                        </h3>
                        <p class="text-primary-text-muted">
                            {{ step.body }}
                        </p>
                    </li>
                </ol>
            </div>
        </section>

        <!-- Impact and mission -->
        <section class="page-section">
            <div class="page-container flex flex-col gap-6">
                <h2 class="section-heading">
                    {{ t('home.impactHeading') }}
                </h2>
                <ul class="grid list-none grid-cols-1 gap-4 p-0 landscape:grid-cols-3">
                    <li
                        v-for="stat in stats"
                        :key="stat"
                        class="card px-5 py-6 text-lg font-semibold text-primary-text"
                    >
                        {{ stat }}
                    </li>
                </ul>
                <p class="max-w-3xl text-primary-text-muted">
                    {{ t('about.storyParagraph2') }}
                </p>
                <NuxtLink
                    :to="linkTo('/about')"
                    class="link w-fit"
                >
                    {{ t('home.missionLink') }}
                </NuxtLink>
            </div>
        </section>

        <!-- Contribute -->
        <section class="page-section bg-primary py-14">
            <div class="page-container-narrow flex flex-col items-center gap-4 text-center">
                <h2 class="text-2xl font-bold text-primary-text-inverted landscape:text-3xl">
                    {{ t('home.contributeHeading') }}
                </h2>
                <p class="text-lg text-primary-text-inverted">
                    {{ t('home.contributeBody') }}
                </p>
                <NuxtLink
                    :to="linkTo('/submit')"
                    data-testid="home-contribute-cta"
                    class="btn btn-on-primary mt-2 text-lg"
                >
                    {{ t('home.contributeCta') }}
                </NuxtLink>
            </div>
        </section>
    </div>
</template>

<script setup lang="ts">
import { useLocaleLink } from '~/composables/useLocaleLink'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { useUmami } from '~/composables/useUmamiTracking'
import {
    BROWSE_CATEGORIES,
    allPrefectureHubs,
    areaPrefectureLink,
    categorySpecialtyLink,
    directoryCounts,
    formatDirectoryCount,
    directoryPrefectures,
    homeAreaPrefectures,
    homePopularLinks,
    type HomePopularLink,
    type PrefectureEntry
} from '~/utils/homeDirectory'
import { hubFacetLabel, hubPlaceName } from '@findadoc/web-base/utils/hubLabels'
import type { SpecialtyCategory } from '@findadoc/graphql'
import generatedPrefectureHubs from '#generated-prefecture-hubs'
import generatedFacetPaths from '#generated-facet-paths'
import directoryStats from '#directory-stats'
import { useHead } from '#imports'
import { jsonLdScript, websiteJsonLd } from '~/utils/structuredData'

const { linkTo, linkRoute } = useLocaleLink()

const { t, locale } = useI18n()
const specialtiesStore = useSpecialtiesStore()
const { track } = useUmami()

useHead({
    script: computed(() => [jsonLdScript('ld-website', websiteJsonLd(String(locale.value)))])
})

const heroIllustration = '/illustrations/characters-together-welcomescreen.svg'

/*
 * This page deliberately loads no map, no Auth0 and no search. Everything below comes
 * from static enums and translated copy, so the homepage can paint without waiting on
 * the API — the search waterfall belongs to /search.
 */
const prefectures = homeAreaPrefectures(generatedPrefectureHubs, directoryPrefectures(directoryStats))

/**
 * Kanji for Japanese and Chinese, romaji otherwise, as on the hubs. Read from vue-i18n's locale,
 * not localeStore, which lags behind a cookie-driven locale on a direct load.
 */
function prefectureLabel(prefecture: PrefectureEntry) {
    return hubPlaceName(prefecture.name, prefecture.nameJa, locale.value)
}

const categories = computed(() =>
    BROWSE_CATEGORIES
        .map(code => specialtiesStore.specialtyCategories.find(option => option.code === code))
        .filter((option): option is NonNullable<typeof option> => !!option))

/** Prefer an indexable Tokyo specialty facet over noindex filtered search. */
function categoryLink(code: SpecialtyCategory) {
    const specialty = specialtiesStore.categoryToSpecialtyMap[code]?.[0]
    return specialty
        ? categorySpecialtyLink(specialty, generatedFacetPaths)
        : { path: '/search' }
}

/** Area chips land on prefecture hubs so crawlers can reach the directory graph from the homepage. */
function areaLink(prefecture: PrefectureEntry) {
    return areaPrefectureLink(prefecture, generatedPrefectureHubs)
}

const popularLinks = homePopularLinks(generatedFacetPaths, prefectures)
// Every generated hub from the full prefecture list, not only the prefectures the stats name.
const allHubPrefectures = allPrefectureHubs(generatedPrefectureHubs)

/** "English-Speaking Doctors and Clinics in Tokyo" or "Female Doctors in Tokyo", as the page it opens is titled. */
function popularLabel(link: HomePopularLink): string {
    if (link.kind === 'language') {
        return t('hubPage.languageHeading', {
            language: hubFacetLabel({ kind: 'language', label: '', locale: link.locale }, locale.value, t),
            prefecture: hubPlaceName(link.prefecture.name, link.prefecture.nameJa, locale.value)
        })
    }
    return t('hubPage.genderHeading', {
        doctors: hubFacetLabel({ kind: 'gender', label: '', gender: link.gender }, locale.value, t),
        prefecture: hubPlaceName(link.prefecture.name, link.prefecture.nameJa, locale.value)
    })
}

const steps = computed(() => [
    { number: 1, title: t('home.howStep1Title'), body: t('home.howStep1Body') },
    { number: 2, title: t('home.howStep2Title'), body: t('home.howStep2Body') },
    { number: 3, title: t('home.howStep3Title'), body: t('home.howStep3Body') }
])

// Exact counts from this build's directory (#directory-stats), grouped the reader's way.
const counts = directoryCounts(directoryStats)
const stats = computed(() => [
    t('home.statFacilities', { n: formatDirectoryCount(counts.facilities, locale.value) }),
    t('home.statProfessionals', { n: formatDirectoryCount(counts.professionals, locale.value) }),
    t('home.statLanguages', { n: formatDirectoryCount(counts.languages, locale.value) })
])
</script>
