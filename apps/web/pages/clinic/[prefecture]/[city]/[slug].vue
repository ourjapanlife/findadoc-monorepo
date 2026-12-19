<template>
    <div
        data-testid="clinic-page"
        class="page-container flex flex-col gap-6 px-4 py-8"
    >
        <NuxtLink
            :to="linkTo('/search')"
            class="btn btn-ghost btn-sm -ml-1 self-start"
            data-testid="clinic-back-to-search"
            @click="track('Back to search', { from: 'clinic' })"
        >
            <svg
                class="size-5 stroke-current"
                viewBox="0 0 24 24"
                fill="none"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="M19 12H5m7-7-7 7 7 7" />
            </svg>
            {{ t('clinicPage.backToSearch') }}
        </NuxtLink>

        <BreadcrumbNav :items="crumbs" />

        <a
            v-if="facility.bookingEnabled && bookingVisible"
            :href="bookUrl"
            class="btn btn-primary self-start"
            data-testid="clinic-page-book"
        >
            {{ t('clinicPage.book') }}
        </a>

        <SearchResultDetails
            :facility="facility"
            heading="h1"
            surface="clinic"
        />

        <ClinicCorrectionPrompt :facility="facility" />

        <HubRelatedFacets
            :heading="t('clinicPage.relatedSpecialtiesHeading')"
            :items="specialtyFacetItems"
            test-id="clinic-related-specialties"
            kind="specialty"
            from="clinic"
        />
        <HubRelatedFacets
            :heading="t('clinicPage.relatedLanguagesHeading')"
            :items="languageFacetItems"
            test-id="clinic-related-languages"
            kind="language"
            from="clinic"
        />
    </div>
</template>

<script setup lang="ts">
import { useLocaleLink } from '~/composables/useLocaleLink'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { createError, navigateTo, useAsyncData, useHead, useRoute } from '#imports'
import { fetchClinicById } from '~/utils/clinicFacility'
import {
    canonicalPathMatches,
    facilityDocumentTitle,
    facilityIdFromSlugParam,
    facilityPath
} from '@findadoc/web-base/utils/clinicPath'
import { bookPageUrl } from '@findadoc/web-base/utils/booking/bookUrl'
import { useClinicLandingMode, useClinicPreviewAccess, useRequestHost } from '~/composables/useClinicLanding'
import { localeCodeFromPath, localizedPath } from '@findadoc/web-base/utils/localePath'
import { facilityCrumbs, facilityFacetLinks, facilityHubPaths } from '~/utils/directoryLinks'
import { loadCityHubIndexable, loadFacetLinkCatalog } from '~/utils/hubDirectory'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import { formatPageTitle } from '@findadoc/web-base/utils/site'
import { breadcrumbListJsonLd, facilityLanguageCodes, jsonLdScript, medicalClinicJsonLd } from '~/utils/structuredData'
import { localeDisplayOptions } from '@findadoc/web-base/stores/localeStore'
import {
    facilityEmail,
    facilityMapsUrl,
    facilityPhone,
    facilityWebsiteUrl
} from '@findadoc/web-base/utils/searchDirectory'
import { useUmami } from '~/composables/useUmamiTracking'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { clinicViewedProps } from '~/utils/analyticsEvents'
import { useLiveFacility } from '~/composables/useLiveFacility'
import { withLiveFacility } from '~/utils/liveFacility'

const route = useRoute()
const { linkTo } = useLocaleLink()
const { t, locale } = useI18n()
const { track } = useUmami()
const specialtiesStore = useSpecialtiesStore()

const facilityId = facilityIdFromSlugParam(String(route.params.slug ?? ''))

if (!facilityId) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const { data } = await useAsyncData(`clinic-${facilityId}`, () => fetchClinicById(facilityId))
const { data: facetLinks } = await useAsyncData(
    `clinic-facet-links:${facilityId}`,
    async () => {
        const record = data.value
        if (!record) {
            return []
        }
        const catalog = await loadFacetLinkCatalog()
        return facilityFacetLinks(record, catalog ?? {})
    }
)

// A one-clinic city hub is noindex, so the breadcrumb skips it. Unknown keeps the city.
const { data: cityHubIndexable } = await useAsyncData(
    `clinic-city-hub:${facilityId}`,
    async () => {
        const cityPath = facilityHubPaths(data.value?.contact?.address, data.value?.online).cityPath
        return cityPath ? (await loadCityHubIndexable(cityPath)) ?? true : false
    }
)

if (!data.value) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const canonicalPath = facilityPath(data.value)

if (!canonicalPathMatches(route.path, canonicalPath)) {
    await navigateTo(localizedPath(canonicalPath, localeCodeFromPath(route.path)), {
        redirectCode: 301,
        replace: true
    })
}

// The insurance answer and confirmation are re-read in the browser so a post-build change shows.
const liveFacility = useLiveFacility(() => [facilityId])
const facility = computed(() => withLiveFacility(data.value!, liveFacility.value))
// The book app is its own host with its own preview cookie, so the link carries `?preview=1`.
const clinicMode = useClinicLandingMode()
const { host } = useRequestHost()
const bookUrl = computed(() => bookPageUrl(facility.value.id, {
    localeCode: String(locale.value),
    requestHost: host,
    preview: clinicMode === 'preview' ? '1' : undefined
}))
// Booking is behind the preview cookie, so the button is added in the browser only and
// never appears in the prerendered page that search engines read.
const canSeePreview = useClinicPreviewAccess()
const bookingVisible = ref(false)
onMounted(() => {
    bookingVisible.value = canSeePreview()
})
const specialtyFacetItems = computed(() => (facetLinks.value ?? [])
    .filter(link => link.kind === 'specialty')
    .map(link => ({ path: link.path, label: link.label })))
const languageFacetItems = computed(() => (facetLinks.value ?? [])
    .filter(link => link.kind === 'language')
    .map(link => ({
        path: link.path,
        label: t('hubPage.languageChip', { language: link.label })
    })))

const japanese = computed(() => isJapaneseLocale(locale.value))

const displayName = computed(() => {
    const record = facility.value
    return ((japanese.value ? record.nameJa : record.nameEn) || record.nameEn).trim()
})

const alternateName = computed(() => {
    const record = facility.value
    const other = japanese.value ? record.nameEn : record.nameJa
    const value = other?.trim() ?? ''
    return value && value !== displayName.value ? value : undefined
})

const knownLanguageCodes = localeDisplayOptions.map(option => option.code)

const availableLanguage = computed(() => facilityLanguageCodes(facility.value, knownLanguageCodes))

const isOnline = computed(() => facility.value.online === true)

const clinicSpecialties = computed(() => [...new Set(facility.value.healthcareProfessionals
    .flatMap(professional => professional.specialties ?? []))]
    .map(code => ({
        code,
        label: specialtiesStore.specialtyDisplayOptions
            .find(option => option.code === code)?.displayText ?? ''
    })))

/** The clinic's city in the page's language; none for an online clinic. */
const cityLabel = computed(() => {
    if (isOnline.value) {
        return ''
    }
    const address = facility.value.contact?.address
    return japanese.value
        ? (address?.cityJa || address?.cityEn || '')
        : (address?.cityEn || address?.cityJa || '')
})

const metaDescription = computed(() => {
    if (isOnline.value) {
        return t('clinicPage.onlineMetaDescription', {
            name: displayName.value
        })
    }

    const address = facility.value.contact?.address
    const city = cityLabel.value
    const prefecture = japanese.value
        ? (address?.prefectureJa || address?.prefectureEn || '')
        : (address?.prefectureEn || address?.prefectureJa || '')

    return t('clinicPage.metaDescription', {
        name: displayName.value,
        city,
        prefecture
    })
})

const documentTitle = computed(() => facilityDocumentTitle(displayName.value, cityLabel.value, locale.value))
const brandedTitle = computed(() => formatPageTitle(documentTitle.value))

const locationPrefecture = computed(() => {
    const address = facility.value.contact?.address
    return japanese.value
        ? (address?.prefectureJa || address?.prefectureEn || '')
        : (address?.prefectureEn || address?.prefectureJa || '')
})

const locationCity = computed(() => {
    const address = facility.value.contact?.address
    return japanese.value
        ? (address?.cityJa || address?.cityEn || '')
        : (address?.cityEn || address?.cityJa || '')
})

const crumbs = computed(() => {
    const hubs = facilityHubPaths(facility.value.contact?.address, facility.value.online)
    return facilityCrumbs({
        homeLabel: t('breadcrumbs.home'),
        prefectureLabel: locationPrefecture.value,
        prefecturePath: hubs.prefecturePath,
        cityLabel: locationCity.value,
        cityPath: cityHubIndexable.value === false ? undefined : hubs.cityPath,
        onlineLabel: isOnline.value ? t('clinicPage.onlineBreadcrumb') : undefined,
        facilityLabel: displayName.value
    })
})

useHead({
    title: documentTitle,
    meta: computed(() => [
        { name: 'description', content: metaDescription.value, key: 'description' },
        { property: 'og:title', content: brandedTitle.value, key: 'og:title' },
        { property: 'og:description', content: metaDescription.value, key: 'og:description' },
        { name: 'twitter:title', content: brandedTitle.value, key: 'twitter:title' },
        { name: 'twitter:description', content: metaDescription.value, key: 'twitter:description' }
    ]),
    script: computed(() => {
        const record = facility.value
        return [
            jsonLdScript('ld-medical-clinic', medicalClinicJsonLd({
                name: displayName.value,
                alternateName: alternateName.value,
                pagePath: localizedPath(canonicalPath, locale.value),
                telephone: facilityPhone(record),
                email: facilityEmail(record),
                websiteUrl: facilityWebsiteUrl(record),
                mapsUrl: facilityMapsUrl(record, japanese.value),
                address: record.contact?.address,
                japanese: japanese.value,
                latitude: record.mapLatitude,
                longitude: record.mapLongitude,
                availableLanguage: availableLanguage.value,
                openingHours: record.openingHours,
                specialties: clinicSpecialties.value
            })),
            jsonLdScript('ld-breadcrumb', breadcrumbListJsonLd(crumbs.value, canonicalPath, locale.value))
        ]
    })
})

onMounted(() => {
    track('Clinic viewed', clinicViewedProps(facility.value))
})
</script>
