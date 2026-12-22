<template>
    <div
        v-if="city"
        data-testid="hub-city-page"
        class="page-container flex flex-col gap-6 px-4 py-8"
    >
        <BreadcrumbNav :items="crumbs" />

        <header class="flex flex-col gap-2">
            <h1 class="text-2xl/tight font-bold text-primary-text">
                {{ heading }}
            </h1>
            <p class="m-0 text-sm text-primary-text-muted">
                {{ facilityCountText }}
            </p>
        </header>

        <HubRelatedFacets
            :heading="t('hubPage.specialtiesHeading')"
            :items="citySpecialtyItems"
            test-id="hub-city-specialty-list"
        />
        <HubRelatedFacets
            :heading="t('hubPage.languagesHeading')"
            :items="cityLanguageItems"
            test-id="hub-city-language-list"
        />
        <HubRelatedFacets
            :heading="t('hubPage.combinationsHeading')"
            :items="combinationItems"
            test-id="hub-city-combination-list"
        />
        <HubRelatedFacets
            :heading="t('hubPage.siblingCitiesHeading')"
            :items="siblingCityItems"
            test-id="hub-city-sibling-list"
        />

        <HubFacilityList :facilities="city.facilities" />
    </div>

    <div
        v-else-if="facet"
        data-testid="hub-facet-page"
        class="page-container flex flex-col gap-6 px-4 py-8"
    >
        <BreadcrumbNav :items="crumbs" />

        <header class="flex flex-col gap-2">
            <h1 class="text-2xl/tight font-bold text-primary-text">
                {{ heading }}
            </h1>
            <p class="m-0 text-sm text-primary-text-muted">
                {{ professionalCountText }}
            </p>
            <!-- The same promise as the /search filter: only a gender on record counts. -->
            <p
                v-if="facet.kind === 'gender'"
                data-testid="hub-gender-note"
                class="m-0 text-sm text-primary-text-muted"
            >
                {{ t('search.genderHint') }}
            </p>
        </header>

        <HubFacetIntro
            :facet="facet"
            :facet-label="facetLabel"
            :prefecture="displayPrefecture"
        />

        <HubFacetFaq :entries="faqEntries" />

        <HubRelatedFacets
            :heading="combinationHeading"
            :items="combinationItems"
            test-id="hub-related-combinations"
        />
        <HubRelatedFacets
            :heading="samePlaceHeading"
            :items="samePlaceItems"
            test-id="hub-related-same-place"
        />
        <HubRelatedFacets
            :heading="nearbyHeading"
            :items="nearbyItems"
            test-id="hub-related-nearby"
        />

        <HubFacilityList :facilities="facet.facilities" />
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import generatedPrefectureHubs from '#generated-prefecture-hubs'
import { createError, navigateTo, useAsyncData, useHead, useRoute } from '#imports'
import { canonicalPathMatches, slugifySegment } from '@findadoc/web-base/utils/clinicPath'
import { localeCodeFromPath, localizedPath } from '@findadoc/web-base/utils/localePath'
import { cityHubCrumbs, facetCrumbs } from '~/utils/directoryLinks'
import {
    breadcrumbListJsonLd,
    facilityItemListEntries,
    faqPageJsonLd,
    itemListJsonLd,
    jsonLdScript
} from '~/utils/structuredData'
import { facetFaqEntries } from '~/utils/facetFaq'
import { facetIntroStats } from '~/utils/facetIntro'
import { loadPrefectureLeaf } from '~/utils/hubDirectory'
import { useDirectoryRelatedLinks } from '~/composables/useDirectoryLinks'
import { usePageNoindex } from '~/composables/usePageNoindex'
import { hubFacetLabel, hubPlaceName, type HubFacetLabelSource } from '@findadoc/web-base/utils/hubLabels'
import { languageFacetPathFromSlugs } from '~/utils/facetPath'
import { languageName } from '@findadoc/web-base/utils/languageName'
import {
    isIndexableCityHub,
    isReservedHubSegment,
    prefectureHubPathFromSlug
} from '~/utils/hubPath'
import { formatPageTitle, headingDocumentTitle, placeKeepingTitle } from '@findadoc/web-base/utils/site'

const route = useRoute()
const { t, locale } = useI18n()

const prefectureSlug = slugifySegment(String(route.params.prefecture ?? ''))
const secondSlug = slugifySegment(String(route.params.city ?? ''))
// Only a language × specialty facet has a third segment (`/tokyo/english-speaking/dentistry`).
const thirdSlug = slugifySegment(String(route.params.specialty ?? '')) || undefined

if (!prefectureSlug || !secondSlug || isReservedHubSegment(prefectureSlug)) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

if (
    import.meta.client
      && Array.isArray(generatedPrefectureHubs)
      && !generatedPrefectureHubs.includes(`/${prefectureSlug}`)
) {
    throw createError({ fatal: true, statusCode: 404, statusMessage: 'Page not found' })
}

const { data } = await useAsyncData(
    `hub-leaf:${prefectureSlug}:${secondSlug}:${thirdSlug ?? ''}`,
    () => loadPrefectureLeaf(prefectureSlug, secondSlug, thirdSlug)
)

if (!data.value) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const related = await useDirectoryRelatedLinks(data.value)

const city = computed(() => data.value?.type === 'city' ? data.value.city : undefined)
const facet = computed(() => data.value?.type === 'facet' ? data.value.facet : undefined)
const canonicalPath = computed(() => city.value?.path ?? facet.value?.path ?? '')
const prefecturePath = computed(() => prefectureHubPathFromSlug(
    city.value?.prefectureSlug ?? facet.value?.prefectureSlug ?? prefectureSlug
))
const displayPrefecture = computed(() => hubPlaceName(
    city.value?.prefectureEn ?? facet.value?.prefectureEn ?? '',
    city.value?.prefectureJa ?? facet.value?.prefectureJa,
    locale.value
))

const displayCity = computed(() => (
    city.value ? hubPlaceName(city.value.cityEn, city.value.cityJa, locale.value) : ''
))

function translatedFacetLabel(item: { label: string, facet?: HubFacetLabelSource }): string {
    return item.facet ? hubFacetLabel(item.facet, locale.value, t) : item.label
}

// The facet in the reader's language ("英語", "牙医"). English keeps the indexed label.
const facetLabel = computed(() => (facet.value ? hubFacetLabel(facet.value, locale.value, t) : ''))
// A combined facet also names its language ("English", "英語").
const facetLanguage = computed(() => (facet.value?.locale ? languageName(facet.value.locale, locale.value) : ''))
const languageFacetPath = computed(() => (
    facet.value?.kind === 'languageSpecialty' && facet.value.locale
        ? languageFacetPathFromSlugs(facet.value.prefectureSlug, facet.value.locale)
        : undefined
))

const heading = computed(() => {
    if (facet.value?.kind === 'languageSpecialty') {
        return t('hubPage.languageSpecialtyHeading', {
            specialty: facetLabel.value,
            language: facetLanguage.value,
            prefecture: displayPrefecture.value
        })
    }
    if (facet.value?.kind === 'specialty') {
        return t('hubPage.specialtyHeading', {
            specialty: facetLabel.value,
            prefecture: displayPrefecture.value
        })
    }
    if (facet.value?.kind === 'language') {
        return t('hubPage.languageHeading', {
            language: facetLabel.value,
            prefecture: displayPrefecture.value
        })
    }
    if (facet.value?.kind === 'gender') {
        return t('hubPage.genderHeading', {
            doctors: facetLabel.value,
            prefecture: displayPrefecture.value
        })
    }
    return t('hubPage.cityHeading', {
        city: displayCity.value,
        prefecture: displayPrefecture.value
    })
})
const crumbs = computed(() => {
    const shared = {
        homeLabel: t('breadcrumbs.home'),
        prefectureLabel: displayPrefecture.value,
        prefecturePath: prefecturePath.value
    }
    if (facet.value) {
        // A language facet has one crumb name, on its own page and as the parent of a language x specialty page.
        const languageCrumb = t('hubPage.languageChip', { language: facetLanguage.value })
        return facetCrumbs({
            ...shared,
            parentFacetLabel: languageFacetPath.value ? languageCrumb : undefined,
            parentFacetPath: languageFacetPath.value,
            facetLabel: facet.value.kind === 'language' ? languageCrumb : facetLabel.value
        })
    }
    return cityHubCrumbs({
        ...shared,
        cityLabel: displayCity.value
    })
})
const facilityCountText = computed(() => t('hubPage.facilityCount', city.value?.facilities.length ?? 0))
const professionalCountText = computed(() => t('hubPage.professionalCount', facet.value?.professionalCount ?? 0))
const citySpecialtyItems = computed(() => (related.value?.prefectureSpecialties ?? []).map(item => ({
    path: item.path,
    label: hubFacetLabel(item, locale.value, t)
})))
const cityLanguageItems = computed(() => (related.value?.prefectureLanguages ?? []).map(item => ({
    path: item.path,
    label: t('hubPage.languageChip', { language: hubFacetLabel(item, locale.value, t) })
})))
const siblingCityItems = computed(() => (related.value?.siblingCities ?? []).map(item => ({
    path: item.path,
    label: hubPlaceName(item.label, item.labelJa, locale.value)
})))
const faqEntries = computed(() => {
    if (!facet.value) {
        return []
    }
    const stats = facetIntroStats(facet.value)
    const names = stats.otherLanguages.map(code => languageName(code, locale.value))
    const languages = names.length
        ? new Intl.ListFormat(locale.value, { style: 'long', type: 'conjunction' }).format(names)
        : ''
    return facetFaqEntries(stats, t, languages)
})
// Chips name what the heading does not: the specialty on a language page, the language on a
// specialty page, and both on a city page.
const combinationHeading = computed(() => {
    if (facet.value?.kind === 'language') {
        return t('hubPage.languageSpecialtiesHeading', { language: facetLabel.value })
    }
    return t('hubPage.specialtyLanguagesHeading', { specialty: facetLabel.value })
})
const combinationItems = computed(() => (related.value?.combinations ?? []).map(item => {
    const specialty = hubFacetLabel({ ...item, kind: 'specialty' }, locale.value, t)
    const language = item.locale ? languageName(item.locale, locale.value) : ''
    let label = t('hubPage.languageSpecialtyChip', { specialty, language })
    if (facet.value?.kind === 'language') {
        label = specialty
    } else if (facet.value?.kind === 'specialty') {
        label = t('hubPage.languageChip', { language })
    }
    return { path: item.path, label }
}))
const SAME_PLACE_HEADING_KEYS = {
    specialty: 'hubPage.relatedSpecialtiesHeading',
    language: 'hubPage.relatedLanguagesHeading',
    gender: 'hubPage.relatedGendersHeading',
    languageSpecialty: 'hubPage.relatedLanguageSpecialtiesHeading'
} as const
const samePlaceHeading = computed(() => t(
    SAME_PLACE_HEADING_KEYS[facet.value?.kind ?? 'specialty'],
    { language: facetLanguage.value }
))
const nearbyHeading = computed(() => {
    if (facet.value?.kind === 'languageSpecialty') {
        return t('hubPage.nearbyLanguageSpecialtyHeading', {
            specialty: facetLabel.value,
            language: facetLanguage.value
        })
    }
    if (facet.value?.kind === 'language') {
        return t('hubPage.nearbyLanguageHeading', { language: facetLabel.value })
    }
    if (facet.value?.kind === 'gender') {
        return t('hubPage.nearbyGenderHeading', { doctors: facetLabel.value })
    }
    return t('hubPage.nearbySpecialtyHeading', { specialty: facetLabel.value })
})
const samePlaceItems = computed(() => (related.value?.samePlace ?? []).map(item => ({
    path: item.path,
    label: facet.value?.kind === 'language'
        ? t('hubPage.languageChip', { language: translatedFacetLabel(item) })
        : translatedFacetLabel(item)
})))
const nearbyItems = computed(() => (related.value?.nearbySame ?? []).map(item => ({
    path: item.path,
    label: hubPlaceName(item.label, item.labelJa, locale.value)
})))
// The heading is translated, so the title is too. English titles are unchanged.
// A language and specialty heading names the place last; its title keeps the place when shortened.
const documentTitle = computed(() => (
    facet.value?.kind === 'languageSpecialty'
        ? placeKeepingTitle(heading.value, specialty => t('hubPage.languageSpecialtyShortTitle', {
            specialty,
            language: facetLanguage.value,
            prefecture: displayPrefecture.value
        }), facetLabel.value)
        : headingDocumentTitle(heading.value)
))
const brandedTitle = computed(() => formatPageTitle(documentTitle.value))
const metaDescription = computed(() => {
    if (facet.value?.kind === 'languageSpecialty') {
        return t('hubPage.languageSpecialtyMeta', {
            specialty: facetLabel.value,
            language: facetLanguage.value,
            prefecture: displayPrefecture.value
        })
    }
    if (facet.value?.kind === 'specialty') {
        return t('hubPage.specialtyMeta', {
            specialty: facetLabel.value,
            prefecture: displayPrefecture.value
        })
    }
    if (facet.value?.kind === 'language') {
        return t('hubPage.languageMeta', {
            language: facetLabel.value,
            prefecture: displayPrefecture.value
        })
    }
    if (facet.value?.kind === 'gender') {
        return t('hubPage.genderMeta', {
            doctors: facetLabel.value,
            prefecture: displayPrefecture.value
        })
    }
    return t('hubPage.cityMeta', {
        city: displayCity.value,
        prefecture: displayPrefecture.value
    })
})
const robots = computed(() => {
    if (facet.value || !city.value) {
        return undefined
    }
    return isIndexableCityHub(city.value.facilities.length) ? undefined : 'noindex'
})
// A noindex hub stays out of the hreflang cluster, so no indexed page names it as an alternate.
const pageNoindex = usePageNoindex()
pageNoindex.value = robots.value === 'noindex'
watch(robots, value => {
    pageNoindex.value = value === 'noindex'
})
onBeforeUnmount(() => {
    pageNoindex.value = false
})

if (!canonicalPathMatches(route.path, canonicalPath.value)) {
    await navigateTo(localizedPath(canonicalPath.value, localeCodeFromPath(route.path)), {
        redirectCode: 301,
        replace: true
    })
} else {
    useHead({
        title: documentTitle,
        meta: computed(() => [
            { name: 'description', content: metaDescription.value, key: 'description' },
            { property: 'og:title', content: brandedTitle.value, key: 'og:title' },
            { property: 'og:description', content: metaDescription.value, key: 'og:description' },
            { name: 'twitter:title', content: brandedTitle.value, key: 'twitter:title' },
            { name: 'twitter:description', content: metaDescription.value, key: 'twitter:description' },
            ...(robots.value ? [{ name: 'robots', content: robots.value, key: 'robots' }] : [])
        ]),
        script: computed(() => [
            jsonLdScript('ld-breadcrumb', breadcrumbListJsonLd(crumbs.value, canonicalPath.value, locale.value)),
            // A noindex city hub is not a list we ask search engines to read.
            ...(robots.value
                ? []
                : [jsonLdScript('ld-item-list', itemListJsonLd(
                    facilityItemListEntries(city.value?.facilities ?? facet.value?.facilities ?? [], locale.value),
                    locale.value
                ))]),
            ...(faqEntries.value.length ? [jsonLdScript('ld-faq', faqPageJsonLd(faqEntries.value))] : [])
        ])
    })
}
</script>
