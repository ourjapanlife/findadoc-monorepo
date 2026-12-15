<template>
    <div
        data-testid="doctor-details"
        class="flex flex-col gap-8"
    >
        <header class="flex flex-col gap-3">
            <div class="flex flex-col gap-1">
                <h1
                    id="doctor-details-title"
                    class="text-2xl/tight font-bold wrap-anywhere text-primary-text"
                >
                    {{ displayName }}
                </h1>
                <p
                    v-if="otherLanguageName"
                    class="m-0 text-lg wrap-anywhere text-primary-text-muted"
                    data-testid="doctor-other-name"
                    :lang="otherName?.lang"
                >
                    {{ otherLanguageName }}
                </p>
                <p
                    v-if="degrees"
                    class="m-0 text-primary-text-muted"
                >
                    {{ degrees }}
                </p>
                <p
                    v-if="genderLabel"
                    class="m-0 mt-1"
                >
                    <span class="sr-only">{{ t('doctorPage.gender') }}</span>
                    <span
                        class="chip h-7 px-2.5 text-xs"
                        data-testid="doctor-gender"
                    >{{ genderLabel }}</span>
                </p>
            </div>
        </header>

        <section
            v-if="specialtyItems.length"
            class="flex flex-col gap-3"
        >
            <h2 class="text-sm font-semibold tracking-wide text-primary-text-muted uppercase">
                {{ t('doctorPage.specialties') }}
            </h2>
            <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0">
                <li
                    v-for="item in specialtyItems"
                    :key="item.label"
                    class="max-w-full min-w-0"
                >
                    <ChipTag
                        :label="item.label"
                        :to="item.to"
                        chip-class="chip-primary h-7 px-2.5 text-xs"
                        :data-testid="item.to ? 'doctor-specialty-link' : undefined"
                        @click="item.to && track('Related clicked', { kind: 'specialty', from: 'doctor' })"
                    />
                </li>
            </ul>
        </section>

        <section
            v-if="languageItems.length"
            class="flex flex-col gap-3"
        >
            <h2 class="text-sm font-semibold tracking-wide text-primary-text-muted uppercase">
                {{ t('doctorPage.languages') }}
            </h2>
            <ul class="m-0 flex list-none flex-wrap gap-1.5 p-0">
                <li
                    v-for="item in languageItems"
                    :key="item.label"
                    class="max-w-full min-w-0"
                >
                    <ChipTag
                        :label="item.label"
                        :to="item.to"
                        chip-class="h-7 px-2.5 text-xs"
                        :data-testid="item.to ? 'doctor-language-link' : undefined"
                        @click="item.to && track('Related clicked', { kind: 'language', from: 'doctor' })"
                    />
                </li>
            </ul>
        </section>

        <section
            v-if="additionalInfo"
            class="flex flex-col gap-3"
        >
            <h2 class="text-sm font-semibold tracking-wide text-primary-text-muted uppercase">
                {{ t('doctorPage.additionalInfo') }}
            </h2>
            <p class="m-0 wrap-anywhere whitespace-pre-line text-primary-text">
                {{ additionalInfo }}
            </p>
        </section>

        <section
            v-if="facilities.length"
            class="flex flex-col gap-3"
        >
            <h2 class="text-sm font-semibold tracking-wide text-primary-text-muted uppercase">
                {{ t('doctorPage.facilities') }}
            </h2>
            <ul class="m-0 flex list-none flex-col gap-3 p-0">
                <li
                    v-for="facility in facilities"
                    :key="facility.id"
                    data-testid="doctor-facility"
                    class="card flex flex-col gap-1 p-4"
                >
                    <NuxtLink
                        :to="facility.path"
                        class="text-lg/snug font-semibold text-primary hover:underline"
                        @click="track('Clinic opened', { from: 'doctor' })"
                    >
                        {{ facility.name }}
                    </NuxtLink>
                    <p
                        v-if="facility.address"
                        class="m-0 text-sm text-primary-text-muted"
                    >
                        {{ facility.address }}
                    </p>
                    <OpeningToday
                        :hours="facility.openingHours"
                        class="mt-1"
                    />
                    <JapaneseInsuranceNote
                        :value="facility.japaneseInsurance"
                        class="mt-2"
                    />
                    <p
                        v-if="facility.payment"
                        class="m-0 text-sm text-primary-text-muted"
                        data-testid="doctor-facility-payment"
                    >
                        <span class="font-semibold">{{ t('search.payment') }}</span>
                        {{ facility.payment }}
                    </p>
                </li>
            </ul>
        </section>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { isListedLanguage, languageName } from '@findadoc/web-base/utils/languageName'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { useUmami } from '~/composables/useUmamiTracking'
import { useLocaleLink } from '~/composables/useLocaleLink'
import { formatHealthcareProfessionalName } from '@findadoc/web-base/utils/nameUtils'
import { isJapaneseLocale, toGqlLocale } from '@findadoc/web-base/utils/activeLocale'
import { facilityPath } from '@findadoc/web-base/utils/clinicPath'
import { formatPaymentTypes } from '@findadoc/web-base/utils/paymentOptions'
import type { ProfessionalSearchResult } from '~/utils/clinicPrerender'
import type { ProfessionalFacetLink } from '~/utils/directoryLinks'
import { Gender, Locale, type LocalizedName, type Specialty } from '@findadoc/graphql'

const props = defineProps<{
    professional: ProfessionalSearchResult
    facetLinks?: ProfessionalFacetLink[]
}>()

const { t, locale } = useI18n()
const specialtiesStore = useSpecialtiesStore()
const { track } = useUmami()
const { linkTo } = useLocaleLink()

const isJapanese = computed(() => isJapaneseLocale(locale.value))
const gqlLocale = computed(() => toGqlLocale(locale.value))

const displayName = computed(() => formatHealthcareProfessionalName(props.professional.names, gqlLocale.value))

function formatOneName(name: LocalizedName): string {
    const first = name.firstName?.trim() ?? ''
    const last = name.lastName?.trim() ?? ''
    if (!first && !last) {
        return ''
    }
    return name.locale === Locale.JaJp ? `${last} ${first}`.trim() : `${first} ${last}`.trim()
}

const otherName = computed(() => (props.professional.names ?? [])
    .map(name => ({ text: formatOneName(name), lang: name.locale === Locale.JaJp ? 'ja' : 'en' }))
    .find(name => name.text && name.text !== displayName.value))

const otherLanguageName = computed(() => otherName.value?.text ?? '')

const degrees = computed(() => (props.professional.degrees ?? []).join(', '))

// Only a sourced answer is shown. "Chose not to say" and "not checked yet" show nothing.
// One neutral chip for every gender: no pink or blue.
const genderLabel = computed(() => {
    if (props.professional.gender === Gender.Female) {
        return t('doctorPage.genderFemale')
    }
    if (props.professional.gender === Gender.Male) {
        return t('doctorPage.genderMale')
    }
    return ''
})

const specialtyItems = computed(() => (props.professional.specialties ?? [])
    .map(code => ({
        label: specialtiesStore.specialtyDisplayOptions.find(option => option.code === code)?.displayText,
        to: facetPathForSpecialty(code)
    }))
    .filter((item): item is { label: string, to: string | undefined } => Boolean(item.label)))

// Named in the reader's language. One chip per name: zh_CN and zh_TW are both "Chinese".
const languageItems = computed(() => {
    const knownCodes = (props.professional.spokenLanguages ?? []).filter(isListedLanguage)
    const items = knownCodes.map(code => ({ label: languageName(code, locale.value), to: facetPathForLocale(code) }))
    return items.filter((item, index) => items.findIndex(other => other.label === item.label) === index)
})

function facetPathForSpecialty(code: Specialty): string | undefined {
    const path = (props.facetLinks ?? []).find(link => link.specialty === code)?.path
    return path === undefined ? undefined : linkTo(path)
}

function facetPathForLocale(code: Locale): string | undefined {
    const path = (props.facetLinks ?? []).find(link => link.locale === code)?.path
    return path === undefined ? undefined : linkTo(path)
}

const additionalInfo = computed(() => props.professional.additionalInfoForPatients?.trim() ?? '')

const facilities = computed(() => props.professional.facilities.map(facility => {
    const address = facility.contact?.address
    const addressText = isJapanese.value
        ? `${address?.prefectureJa ?? ''}${address?.cityJa ?? ''}`
        : [address?.cityEn, address?.prefectureEn].filter(Boolean).join(', ')

    return {
        id: facility.id,
        path: linkTo(facilityPath(facility)),
        name: (isJapanese.value ? facility.nameJa : facility.nameEn) || facility.nameEn,
        address: addressText,
        japaneseInsurance: facility.japaneseInsurance,
        openingHours: facility.openingHours,
        // Types only here; the clinic page lists the brands. Unknown shows nothing.
        payment: formatPaymentTypes(facility.paymentOptions, t)
    }
}))
</script>
