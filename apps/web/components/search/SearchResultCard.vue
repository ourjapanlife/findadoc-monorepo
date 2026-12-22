<template>
    <article
        data-testid="search-result-card"
        :data-open-status="result.openStatus"
        class="card relative flex flex-col gap-3 p-5 transition"
        :class="[
            active ? 'border-primary bg-primary/5' : 'hover:border-primary hover:bg-primary/5',
            /* Closed for the picked time: still listed, on a dashed card. No opacity, so the text keeps its contrast. */
            result.openStatus === 'closed' && !active ? 'border-dashed border-border-strong bg-primary-bg' : '',
        ]"
    >
        <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
                <h3 class="text-lg/snug font-semibold text-primary-text">
                    <!--
                        Stretched link: the heading is the one focusable control, and its
                        ::after covers the card so the whole surface is clickable. The href is
                        the indexable clinic URL; Back returns to this search.
                    -->
                    <NuxtLink
                        :to="linkTo(detailsRoute)"
                        :aria-current="active ? 'true' : undefined"
                        class="after:absolute after:inset-0 after:rounded-xl after:content-['']"
                        @click="track('Clinic opened', { from })"
                    >
                        {{ facilityName }}
                    </NuxtLink>
                </h3>
                <p class="m-0 text-sm text-primary-text-muted">
                    {{ addressSummary }}
                </p>
                <p
                    v-if="distanceText"
                    data-testid="search-result-distance"
                    class="m-0 text-sm font-medium text-primary-text"
                >
                    {{ distanceText }}
                </p>
            </div>
            <svg
                class="mt-1 size-5 shrink-0 stroke-primary-text-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="m9 6 6 6-6 6" />
            </svg>
        </div>

        <p
            v-if="openStatusLabelKey"
            data-testid="search-result-open-status"
            class="m-0 text-sm font-semibold"
            :class="result.openStatus === 'open' ? 'text-success' : 'text-primary-text-muted'"
        >
            {{ t(openStatusLabelKey) }}
        </p>
        <OpeningToday :hours="result.openingHours" />
        <JapaneseInsuranceNote
            :value="result.japaneseInsurance"
            :guide-link="false"
        />
        <CareServicePills :services="result.careServices" />
        <LanguageChips
            :names="languages"
            :clinic-caveat="listsClinicOnlyLanguage"
        />

        <!-- With a doctor filter set, say how many of the clinic's doctors it left. -->
        <DoctorMatchMeter
            v-if="matchCountText"
            :text="matchCountText"
            :matching="result.healthcareProfessionals.length"
            :total="result.listedProfessionalCount ?? 0"
            test-id="search-result-match-count"
        />

        <p
            v-if="listsNoDoctors"
            data-testid="search-result-no-professionals"
            class="m-0 text-sm text-primary-text-muted"
        >
            {{ t('search.noProfessionalsYet') }}
        </p>
        <ul
            v-else
            class="m-0 flex list-none flex-col gap-2 p-0 text-primary-text"
        >
            <li
                v-for="professional in visibleProfessionals"
                :key="professional.id"
                class="flex flex-col"
            >
                <span class="leading-snug">
                    <NuxtLink
                        :to="linkTo(professional.path)"
                        class="relative z-10 font-medium text-primary hover:underline"
                        @click="track('Doctor opened', { from })"
                    >
                        {{ professional.name }}
                    </NuxtLink>
                    <span
                        v-if="professional.degrees"
                        class="text-sm text-primary-text-muted"
                    >, {{ professional.degrees }}</span>
                </span>
                <span
                    v-if="professional.specialties"
                    class="text-sm/snug text-primary-text-muted"
                >{{ professional.specialties }}</span>
            </li>
            <li
                v-if="hiddenProfessionalCount > 0"
                class="text-sm font-medium text-primary"
            >
                {{ moreProfessionalsText }}
            </li>
        </ul>
    </article>
</template>

<script setup lang="ts">
import { useLocaleLink } from '~/composables/useLocaleLink'
import { computed } from 'vue'
import DoctorMatchMeter from '~/components/search/DoctorMatchMeter.vue'
import { useI18n } from 'vue-i18n'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { formatHealthcareProfessionalName } from '@findadoc/web-base/utils/nameUtils'
import { isJapaneseLocale, toGqlLocale } from '@findadoc/web-base/utils/activeLocale'
import { facilityPath } from '@findadoc/web-base/utils/clinicPath'
import { formatDistance } from '@findadoc/web-base/utils/nearMe'
import { spokenLanguageNames } from '@findadoc/web-base/utils/languageName'
import { listSeparator } from '~/utils/listJoin'
import { cardAddressSummary } from '@findadoc/web-base/utils/hubLabels'
import { professionalPath } from '~/utils/doctorPath'
import { useUmami } from '~/composables/useUmamiTracking'
import type { FacilitySearchResult } from '@findadoc/web-base/utils/searchDirectory'
import { openStatusLabelKey as statusLabelKey } from '@findadoc/web-base/utils/searchOpenTime'
import { useSearchResultsStore } from '~/stores/searchResultsStore'

const { linkTo } = useLocaleLink()

const props = defineProps<{
    result: FacilitySearchResult
    from: 'results' | 'hub'
    active?: boolean
    /** True while a doctor-level filter is set, so "2 of 8 doctors match" means something. */
    showMatchCount?: boolean
}>()

const { track } = useUmami()

const MAX_VISIBLE_PROFESSIONALS = 3

const { t, locale } = useI18n()
const specialtiesStore = useSpecialtiesStore()
const searchResultsStore = useSearchResultsStore()

// Says in words what the gray card shows, so the status reaches screen readers too.
const openStatusLabelKey = computed(() => statusLabelKey(searchResultsStore.selectedOpenTime, props.result.openStatus))

// Keyed off vue-i18n, not localeStore: the store lags behind a cookie-driven locale.
const isJapanese = computed(() => isJapaneseLocale(locale.value))

const facilityName = computed(() => (isJapanese.value ? props.result.nameJa : props.result.nameEn) || props.result.nameEn)

const addressSummary = computed(() => {
    const address = props.result.contact?.address
    return address ? cardAddressSummary(address, locale.value, isJapanese.value) : ''
})

/**
 * Every language spoken by any matching professional here, most common first, then the
 * languages the clinic itself lists. A clinic with no named doctor still shows them.
 */
const languages = computed(() => {
    const counts = new Map<string, number>()
    for (const professional of props.result.healthcareProfessionals) {
        for (const code of professional.spokenLanguages ?? []) {
            counts.set(code, (counts.get(code) ?? 0) + 1)
        }
    }
    for (const code of props.result.supportedLanguages ?? []) {
        if (!counts.has(code)) {
            counts.set(code, 0)
        }
    }

    // Named in the reader's language; codes the directory does not list are dropped.
    return spokenLanguageNames([...counts.entries()].sort((a, b) => b[1] - a[1]).map(([code]) => code), locale.value)
})

/** A language only the clinic lists, which none of the doctors shown speaks, carries the clinic caveat. */
const listsClinicOnlyLanguage = computed(() => {
    const spoken = new Set(props.result.healthcareProfessionals.flatMap(professional => professional.spokenLanguages ?? []))
    return (props.result.supportedLanguages ?? []).some(code => !spoken.has(code))
})

const professionals = computed(() => props.result.healthcareProfessionals.map(professional => ({
    id: professional.id,
    path: professionalPath(professional),
    name: formatHealthcareProfessionalName(professional.names, toGqlLocale(locale.value)),
    degrees: (professional.degrees ?? []).join(', '),
    specialties: (professional.specialties ?? [])
        .map(code => specialtiesStore.specialtyDisplayOptions.find(option => option.code === code)?.displayText)
        .filter((name): name is string => !!name)
        .join(listSeparator(locale.value))
})))

/*
 * `healthcareProfessionals` holds only the doctors who match the filters. A language search can
 * match the clinic's own languages and none of its doctors, so ask the clinic whether it lists any.
 */
const listsNoDoctors = computed(() => !props.result.healthcareProfessionals.length
  && !(props.result.healthcareProfessionalIds ?? []).length)

const visibleProfessionals = computed(() => professionals.value.slice(0, MAX_VISIBLE_PROFESSIONALS))
const hiddenProfessionalCount = computed(() => Math.max(0, professionals.value.length - MAX_VISIBLE_PROFESSIONALS))

// In script rather than the template: i18n/cleanUnusedLocaleKeys.js only sees template t() calls with no second argument.
const moreProfessionalsText = computed(() => t('search.moreProfessionals', { n: hiddenProfessionalCount.value }))

/** Shown only while results are sorted by distance. Straight-line, so the wording says so. */
const distanceText = computed(() => {
    const meters = props.result.distanceMeters
    return meters === undefined ? '' : t('search.distanceAway', { distance: formatDistance(meters, locale.value) })
})

const matchCountText = computed(() => {
    const total = props.result.listedProfessionalCount ?? 0
    const matching = props.result.healthcareProfessionals.length
    // "1 of 1" says nothing a lone doctor's name does not.
    if (!props.showMatchCount || total < 2 || !matching) return ''
    return t('search.doctorsMatch', { n: matching, total }, matching)
})

const detailsRoute = computed(() => facilityPath(props.result))
</script>
