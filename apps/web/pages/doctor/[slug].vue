<template>
    <div
        data-testid="doctor-page"
        class="page-container flex flex-col gap-6 px-4 py-8"
    >
        <NuxtLink
            :to="linkTo('/search')"
            class="btn btn-ghost btn-sm -ml-1 self-start"
            data-testid="doctor-back-to-search"
            @click="track('Back to search', { from: 'doctor' })"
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
            {{ t('doctorPage.backToSearch') }}
        </NuxtLink>

        <BreadcrumbNav :items="crumbs" />

        <DoctorDetails
            :professional="professional"
            :facet-links="facetLinks ?? []"
        />
    </div>
</template>

<script setup lang="ts">
import { useLocaleLink } from '~/composables/useLocaleLink'
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { createError, navigateTo, useAsyncData, useHead, useRoute } from '#imports'
import { fetchDoctorById } from '~/utils/doctorProfessional'
import { canonicalPathMatches, facilityPath } from '@findadoc/web-base/utils/clinicPath'
import { localeCodeFromPath, localizedPath } from '@findadoc/web-base/utils/localePath'
import { facilityHubPaths, professionalCrumbs, professionalFacetLinks } from '~/utils/directoryLinks'
import { professionalDocumentTitle, professionalIdFromSlugParam, professionalPath } from '~/utils/doctorPath'
import { loadCityHubIndexable, loadFacetLinkCatalog } from '~/utils/hubDirectory'
import { formatHealthcareProfessionalName } from '@findadoc/web-base/utils/nameUtils'
import { isJapaneseLocale, toGqlLocale } from '@findadoc/web-base/utils/activeLocale'
import { formatPageTitle } from '@findadoc/web-base/utils/site'
import { breadcrumbListJsonLd, displayedLanguageCodes, jsonLdScript, physicianJsonLd } from '~/utils/structuredData'
import { useUmami } from '~/composables/useUmamiTracking'
import { doctorViewedProps } from '~/utils/analyticsEvents'
import { localeDisplayOptions } from '@findadoc/web-base/stores/localeStore'
import { spokenLanguageNames } from '@findadoc/web-base/utils/languageName'
import { joinListForLocale } from '~/utils/listJoin'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { Locale } from '@findadoc/graphql'
import { useLiveFacility } from '~/composables/useLiveFacility'
import { usePageNoindex } from '~/composables/usePageNoindex'
import { withLiveFacility } from '~/utils/liveFacility'

const route = useRoute()
const { linkTo } = useLocaleLink()
const { t, locale } = useI18n()
const specialtiesStore = useSpecialtiesStore()
const { track } = useUmami()

const professionalId = professionalIdFromSlugParam(String(route.params.slug ?? ''))

if (!professionalId) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const { data } = await useAsyncData(`doctor-${professionalId}`, () => fetchDoctorById(professionalId))
const { data: facetLinks } = await useAsyncData(
    `doctor-facet-links:${professionalId}`,
    async () => {
        const record = data.value
        if (!record) {
            return []
        }
        const catalog = await loadFacetLinkCatalog()
        return professionalFacetLinks(record, record.facilities, catalog ?? {})
    }
)

// A one-clinic city hub is noindex, so the breadcrumb skips it. Unknown keeps the city.
const { data: cityHubIndexable } = await useAsyncData(
    `doctor-city-hub:${professionalId}`,
    async () => {
        const cityPath = facilityHubPaths(data.value?.facilities[0]?.contact?.address).cityPath
        return cityPath ? (await loadCityHubIndexable(cityPath)) ?? true : false
    }
)

if (!data.value) {
    throw createError({ statusCode: 404, statusMessage: 'Page not found' })
}

const canonicalPath = professionalPath(data.value)

if (!canonicalPathMatches(route.path, canonicalPath)) {
    await navigateTo(localizedPath(canonicalPath, localeCodeFromPath(route.path)), {
        redirectCode: 301,
        replace: true
    })
}

// Each clinic's insurance answer and confirmation are re-read in the browser so a post-build change shows.
const liveFacilities = useLiveFacility(() => (data.value?.facilities ?? []).map(facility => facility.id))
const professional = computed(() => {
    const record = data.value!
    return {
        ...record,
        facilities: record.facilities.map(facility => withLiveFacility(facility, liveFacilities.value))
    }
})

const displayName = computed(() => formatHealthcareProfessionalName(professional.value.names, toGqlLocale(locale.value)))

const alternateName = computed(() => {
    const other = formatHealthcareProfessionalName(
        professional.value.names,
        isJapaneseLocale(locale.value) ? Locale.EnUs : Locale.JaJp
    )
    return other && other !== displayName.value ? other : undefined
})

const knownLanguageCodes = localeDisplayOptions.map(option => option.code)

const physicianSpecialties = computed(() => (professional.value.specialties ?? [])
    .map(code => ({
        code,
        label: specialtiesStore.specialtyDisplayOptions
            .find(option => option.code === code)?.displayText ?? ''
    })))

const knowsLanguage = computed(() => displayedLanguageCodes(
    professional.value.spokenLanguages ?? [],
    knownLanguageCodes
))

const worksFor = computed(() => {
    const japanese = isJapaneseLocale(locale.value)
    return professional.value.facilities.flatMap(facility => {
        const name = ((japanese ? facility.nameJa : facility.nameEn) || facility.nameEn).trim()
        if (!name) {
            return []
        }
        const address = facility.contact?.address
        return [{
            name,
            pagePath: localizedPath(facilityPath(facility), locale.value),
            city: japanese
                ? (address?.cityJa || address?.cityEn || '')
                : (address?.cityEn || address?.cityJa || ''),
            prefecture: japanese
                ? (address?.prefectureJa || address?.prefectureEn || '')
                : (address?.prefectureEn || address?.prefectureJa || '')
        }]
    })
})

const MAX_DESCRIBED_SPECIALTIES = 3

const metaDescription = computed(() => {
    const specialties = (professional.value.specialties ?? [])
        .map(code => specialtiesStore.specialtyDisplayOptions.find(option => option.code === code)?.displayText)
        .filter((name): name is string => !!name)
    const languages = spokenLanguageNames(professional.value.spokenLanguages ?? [], locale.value)
    const values = {
        name: displayName.value,
        // A long list would push the clinic and languages out of the snippet.
        specialties: joinListForLocale(specialties.slice(0, MAX_DESCRIBED_SPECIALTIES), locale.value)
          || t('doctorPage.specialtiesFallback'),
        languages: joinListForLocale(languages, locale.value) || t('doctorPage.languagesFallback')
    }
    const clinic = worksFor.value[0]
    return clinic?.city
        ? t('doctorPage.metaDescriptionAtClinic', { ...values, clinic: clinic.name, city: clinic.city })
        : t('doctorPage.metaDescription', values)
})

// A doctor with no public clinic gives a patient nothing to act on: the page stays out of search.
const noClinic = computed(() => professional.value.facilities.length === 0)
const pageNoindex = usePageNoindex()
pageNoindex.value = noClinic.value
watch(noClinic, value => {
    pageNoindex.value = value
})
onBeforeUnmount(() => {
    pageNoindex.value = false
})

const documentTitle = computed(() => professionalDocumentTitle(displayName.value, worksFor.value[0]?.city ?? '', locale.value))
const brandedTitle = computed(() => formatPageTitle(documentTitle.value))

const crumbs = computed(() => {
    const firstFacility = professional.value.facilities[0]
    const address = firstFacility?.contact?.address
    const hubs = facilityHubPaths(address)
    const japanese = isJapaneseLocale(locale.value)
    const prefectureLabel = japanese
        ? (address?.prefectureJa || address?.prefectureEn || '')
        : (address?.prefectureEn || address?.prefectureJa || '')
    const cityLabel = japanese
        ? (address?.cityJa || address?.cityEn || '')
        : (address?.cityEn || address?.cityJa || '')

    return professionalCrumbs({
        homeLabel: t('breadcrumbs.home'),
        prefectureLabel: hubs.prefecturePath ? prefectureLabel : undefined,
        prefecturePath: hubs.prefecturePath,
        cityLabel: hubs.cityPath ? cityLabel : undefined,
        cityPath: cityHubIndexable.value === false ? undefined : hubs.cityPath,
        professionalLabel: displayName.value
    })
})

useHead({
    title: documentTitle,
    meta: computed(() => [
        { name: 'description', content: metaDescription.value, key: 'description' },
        { property: 'og:title', content: brandedTitle.value, key: 'og:title' },
        { property: 'og:description', content: metaDescription.value, key: 'og:description' },
        { name: 'twitter:title', content: brandedTitle.value, key: 'twitter:title' },
        { name: 'twitter:description', content: metaDescription.value, key: 'twitter:description' },
        ...(noClinic.value ? [{ name: 'robots', content: 'noindex', key: 'robots' }] : [])
    ]),
    script: computed(() => [
        jsonLdScript('ld-physician', physicianJsonLd({
            name: displayName.value,
            alternateName: alternateName.value,
            pagePath: localizedPath(canonicalPath, locale.value),
            specialties: physicianSpecialties.value,
            knowsLanguage: knowsLanguage.value,
            worksFor: worksFor.value
        })),
        jsonLdScript('ld-breadcrumb', breadcrumbListJsonLd(crumbs.value, canonicalPath, locale.value))
    ])
})

onMounted(() => {
    track('Doctor viewed', doctorViewedProps(professional.value))
})
</script>
