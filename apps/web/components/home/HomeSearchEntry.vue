<template>
    <!--
        action/method are not decoration. The homepage is prerendered, so this form is
        in the HTML and clickable before Vue hydrates — and it is the primary control on
        the page. Without them an early submit fired a native GET to "/" and lost the
        user's selection. With them the same submit lands on /search with the filters
        applied, which is also what happens with JavaScript disabled.
    -->
    <form
        action="/search"
        method="get"
        data-testid="home-search-entry"
        :data-hydrated="hydrated || undefined"
        class="card flex w-full max-w-xl flex-col gap-3 p-5"
        @submit.prevent="submitSearch"
    >
        <!--
            Choose care from the list, or type a symptom, care, or clinic name. The list works
            before hydration; the box needs the script, and starts once it is chosen.
        -->
        <FilterSegments
            v-model="careMode"
            :legend="t('search.careSearchMode')"
            :options="careModeOptions"
            test-id="home-care-mode"
        />
        <LazyHomeCareSearch
            v-if="careMode === CARE_MODE.SEARCH"
            v-model:picked="pickedCare"
            :available-specialties="availableSpecialties"
        />
        <!-- Hidden, not removed, while the box is chosen: switching back keeps the list's choice. Disabled, it is not sent. -->
        <div
            v-show="careMode !== CARE_MODE.SEARCH"
            class="flex min-w-0 flex-1 flex-col gap-1.5"
        >
            <label
                for="home-specialty"
                class="field-label mb-0"
            >{{ t('home.searchSpecialtyLabel') }}</label>
            <select
                id="home-specialty"
                name="specialty"
                data-testid="home-specialty"
                class="field"
                :disabled="careMode === CARE_MODE.SEARCH"
            >
                <option value="">
                    {{ t('searchBar.allSpecialties') }}
                </option>
                <!-- Grouped like the search page's two-step picker, with no script before hydration. -->
                <optgroup
                    v-for="group in specialtyGroups"
                    :key="group.code"
                    :label="group.displayText"
                >
                    <option
                        v-for="option in group.options"
                        :key="option.code"
                        :value="specialtyQueryParam(option.code)"
                    >
                        {{ option.displayText }}
                    </option>
                </optgroup>
            </select>
        </div>

        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <label
                for="home-language"
                class="field-label mb-0"
            >{{ t('home.searchLanguageLabel') }}</label>
            <select
                id="home-language"
                name="language"
                data-testid="home-language"
                class="field"
            >
                <option value="">
                    {{ t('home.searchAnyLanguage') }}
                </option>
                <option
                    v-for="option in languageOptions"
                    :key="option.code"
                    :value="languageQueryParam(option.code)"
                >
                    {{ languageName(option.code, locale) }}
                </option>
            </select>
        </div>

        <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            <label
                for="home-area"
                class="field-label mb-0"
            >{{ t('home.searchAreaLabel') }}</label>
            <select
                id="home-area"
                name="prefecture"
                data-testid="home-area"
                class="field"
            >
                <option value="">
                    {{ t('home.searchAnyArea') }}
                </option>
                <!--
                    Prefectures under their region, north to south. A region of several prefectures
                    starts with a whole-region option, so a search can cover just that area.
                -->
                <optgroup
                    v-for="group in prefectureGroups"
                    :key="group.region"
                    :label="t(REGION_LABEL_KEYS[group.region])"
                >
                    <option
                        v-if="group.wholeRegion"
                        :value="group.wholeRegion.value"
                        :data-testid="`home-area-region-${group.wholeRegion.value}`"
                    >
                        {{ group.wholeRegion.label }}
                    </option>
                    <option
                        v-for="prefecture in group.prefectures"
                        :key="prefecture.name"
                        :value="prefectureQueryParam(prefecture.name)"
                    >
                        {{ prefectureOptionLabel(prefecture, locale) }}
                    </option>
                </optgroup>
            </select>
        </div>

        <!--
            One closed line, so the card stays short. A native <details>, so it opens before
            hydration too. Payment stays on /search.
        -->
        <details
            data-testid="home-more-options"
            class="group rounded-lg border border-accent-bg"
        >
            <summary
                class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3
                    text-sm font-semibold text-primary hover:bg-primary/5 hover:text-primary-hover focus-visible:outline-2
                    focus-visible:outline-primary [&::-webkit-details-marker]:hidden"
            >
                {{ t('home.moreOptions') }}
                <SVGAccordionArrow
                    class="size-3 shrink-0 fill-current transition-transform group-open:rotate-180"
                    aria-hidden="true"
                />
            </summary>
            <div class="flex flex-col gap-4 border-t border-accent-bg p-3">
                <FilterSegments
                    name="type"
                    :legend="t('search.typeLabel')"
                    :options="professionalTypeOptions(t)"
                    test-id="home-filter-type"
                />
                <FilterSegments
                    name="gender"
                    :legend="t('search.genderLabel')"
                    :options="genderOptions(t)"
                    :hint="t('search.genderHint')"
                    test-id="home-filter-gender"
                />
                <FilterSegments
                    name="insurance"
                    :legend="t('search.insuranceLabel')"
                    :options="insuranceOptions(t)"
                    :hint="t('search.clinicFiltersHint')"
                    test-id="home-filter-insurance"
                />
            </div>
        </details>

        <!--
            Two ways to send the same form. Search near me asks for a position from this tap, never on page
            load, then opens /search sorted by distance. Before hydration it submits `sort=near`, and /search
            offers its own Near me button.
        -->
        <div class="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
                type="submit"
                data-testid="home-search-submit"
                class="btn btn-primary w-full"
            >
                {{ t('home.searchSubmit') }}
            </button>
            <button
                type="submit"
                name="sort"
                :value="NEAR_ME_SORT"
                data-testid="home-search-near-me"
                class="btn btn-secondary w-full gap-2"
                :aria-busy="isLocating"
                aria-describedby="home-near-me-status"
            >
                <svg
                    class="size-4 shrink-0 stroke-current"
                    :class="isLocating ? 'animate-pulse' : ''"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <circle
                        cx="12"
                        cy="12"
                        r="7"
                    />
                    <circle
                        cx="12"
                        cy="12"
                        r="2.5"
                    />
                    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                </svg>
                {{ t('home.searchNearMe') }}
            </button>
        </div>
        <p
            id="home-near-me-status"
            data-testid="home-near-me-status"
            aria-live="polite"
            class="m-0 text-sm text-primary-text-muted"
            :class="isLocating ? '' : 'sr-only'"
        >
            {{ isLocating ? t('search.nearMeLocating') : '' }}
        </p>
    </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { PrefectureEntry } from '~/utils/homeDirectory'
import type { PickedCare } from '~/utils/careSearch'
import { useI18n } from 'vue-i18n'
import { navigateTo } from '#imports'
import SVGAccordionArrow from '@findadoc/web-base/assets/icons/accordion-arrow.svg'
import FilterSegments from '~/components/search/FilterSegments.vue'
import { genderOptions, insuranceOptions, professionalTypeOptions } from '~/utils/searchMoreFilterLabels'
import { useLocaleLink } from '~/composables/useLocaleLink'
import { NEAR_ME_STATUS, useNearMeStore } from '~/stores/nearMeStore'
import { NEAR_ME_SORT } from '@findadoc/web-base/utils/nearMe'
import { useUmami } from '~/composables/useUmamiTracking'
import { searchSubmittedProps } from '~/utils/analyticsEvents'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { localeDisplayOptions } from '@findadoc/web-base/stores/localeStore'
import { languageName } from '@findadoc/web-base/utils/languageName'
import { SEARCHABLE_LANGUAGES, prefectureOptionLabel, totalFacilities } from '~/utils/homeDirectory'
import { availableSpecialtyOptions } from '~/utils/directoryCoverage'
import { groupOptions, specialtiesForGroup } from '@findadoc/web-base/utils/specialtyPicker'
import { CATEGORY_LABEL_KEYS } from '@findadoc/web-base/utils/specialtyLabelKeys'
import { useDirectoryCoverage } from '~/composables/useDirectoryCoverage'
import {
    REGION_LABEL_KEYS,
    REGION_PREFECTURES,
    prefecturesInRegion,
    regionFromAreaValue,
    regionSearchParam,
    regionsWithPrefectures,
    type JapanRegion
} from '@findadoc/web-base/utils/japanRegions'

// The template compares vue-i18n's locale, not localeStore: the store only updates when someone
// uses the language picker, so a direct Japanese load would still read en-US. i18n says "ja-JP".
const { linkRoute } = useLocaleLink()
const { t, locale } = useI18n()
const specialtiesStore = useSpecialtiesStore()
const { track } = useUmami()
const nearMe = useNearMeStore()
const isLocating = computed(() => nearMe.status === NEAR_ME_STATUS.LOCATING)
// Set once the form's handlers are live; before that a tap is a plain form submit.
const hydrated = ref(false)
onMounted(() => {
    hydrated.value = true
})

// The homepage has no prefecture of its own, so only the country-wide lists load.
const { prefectures, specialties: availableSpecialties } = useDirectoryCoverage(ref(''))

/** "All of Kanto (120)". Hokkaido is one prefecture, so its prefecture option already covers it. */
function wholeRegionOption(region: JapanRegion, entries: readonly PrefectureEntry[]) {
    if (REGION_PREFECTURES[region].length < 2) {
        return undefined
    }
    const name = t('home.searchWholeRegion', { region: t(REGION_LABEL_KEYS[region]) })
    const total = totalFacilities(entries)
    return {
        value: regionSearchParam(region),
        label: total === undefined ? name : `${name} (${total})`
    }
}

const prefectureGroups = computed(() => regionsWithPrefectures(prefectures.value, undefined)
    .map(region => {
        const entries = prefecturesInRegion(prefectures.value, region)
        return { region, prefectures: entries, wholeRegion: wholeRegionOption(region, entries) }
    }))

/** Same encoding as the search URL: `dentistry`, `en`, `tokyo`. */
function specialtyQueryParam(code: string): string {
    return code.replaceAll('_', '-').toLowerCase()
}

function prefectureQueryParam(name: string): string {
    return name.toLowerCase()
}

function languageQueryParam(code: string): string {
    const [language, region] = code.split('_')
    const languageTag = (language ?? code).toLowerCase()
    if (languageTag === 'zh' && region) {
        return `zh-${region.toLowerCase()}`
    }
    return languageTag
}

/*
 * The first render uses the counts this build computed, so the form paints with no API call.
 * After mount, the live coverage narrows specialties to those with a professional, most
 * available first, and refreshes the prefectures. The location list is prefectures rather
 * than cities on purpose: a city picker needs a prefecture first.
 */
const specialtyOptions = computed(() => availableSpecialtyOptions(
    specialtiesStore.specialtyDisplayOptions,
    availableSpecialties.value,
    ''
))

const specialtyGroups = computed(() => groupOptions(code => t(CATEGORY_LABEL_KEYS[code]), availableSpecialties.value, undefined)
    .map(group => ({ ...group, options: specialtiesForGroup(specialtyOptions.value, group.code) }))
    .filter(group => group.options.length > 0))

/** How the card asks for care: the list, or one box to type in. Not sent with the search. */
const CARE_MODE = { LIST: 'list', SEARCH: 'search' } as const
const careMode = ref<string>(CARE_MODE.LIST)
// A choice tapped before hydration is only in the page; keep it, as the form does for the lists.
onMounted(() => {
    const typed = document.querySelector<HTMLInputElement>('[data-testid="home-care-mode-search"] input')
    if (typed?.checked) careMode.value = CARE_MODE.SEARCH
})
/** Care picked in the box. Sent only while the box is chosen; kept while the list is, for switching back. */
const pickedCare = ref<PickedCare>()
const careModeOptions = computed(() => [
    { value: CARE_MODE.LIST, label: t('search.careSearchModeBrowse') },
    { value: CARE_MODE.SEARCH, label: t('search.careSearchModeSearch') }
])

const languageOptions = computed(() =>
    SEARCHABLE_LANGUAGES
        .map(code => localeDisplayOptions.find(option => option.code === code))
        .filter((option): option is NonNullable<typeof option> => !!option))

/*
 * Read the selections off the form rather than from refs.
 *
 * With v-model, a value chosen before hydration was wiped the moment Vue hydrated
 * and reset each <select> from its own (empty) reactive state — the user's choice
 * silently vanished and the search ran unfiltered. The form element is the single
 * source of truth for both the JS path and the no-JS path, so there is nothing left
 * to clobber.
 */
async function submitSearch(event: Event) {
    const form = event.target as HTMLFormElement
    const nearMeAsked = (event as SubmitEvent).submitter?.getAttribute('value') === NEAR_ME_SORT
    // A second tap while the browser is still answering just waits for the first.
    if (nearMeAsked && isLocating.value) return
    const query: Record<string, string> = {}

    for (const [key, value] of new FormData(form).entries()) {
        if (typeof value === 'string' && value !== '') {
            query[key] = value
        }
    }

    // A whole-region option shares the list's name; send it as the search page's own region param.
    const region = regionFromAreaValue(query.prefecture)
    if (region !== undefined) {
        delete query.prefecture
        query.region = regionSearchParam(region)
    }

    // The position stays in memory for /search; only the fixed word `near` goes in the URL.
    if (nearMeAsked && await locateForSearch()) {
        query.sort = NEAR_ME_SORT
    }

    track('Search submitted', searchSubmittedProps({
        specialty: Boolean(query.specialty || query.group || query.service),
        language: Boolean(query.language),
        region: Boolean(query.region),
        prefecture: Boolean(query.prefecture),
        moreOptions: Boolean(query.type || query.gender || query.insurance)
    }))
    void navigateTo(linkRoute({ path: '/search', query }))
}

/**
 * Asks for a position, or reuses one from earlier in this visit. A refusal still opens /search, unsorted,
 * where Near me says why.
 */
async function locateForSearch(): Promise<boolean> {
    const position = nearMe.position ?? await nearMe.locate()
    if (position) {
        track('Near me', { result: 'located' })
        return true
    }
    track('Near me', { result: nearMe.status === NEAR_ME_STATUS.DENIED ? 'denied' : 'unavailable' })
    return false
}
</script>
