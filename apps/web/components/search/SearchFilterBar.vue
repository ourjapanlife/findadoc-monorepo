<template>
    <!--
        Always sticky. Every filter lives in one top sheet that opens under the bar and
        over the results, scrolls inside the screen, and closes with the toggle, Show results,
        Escape, or a tap on the results. The blur sits on the inner bar, not here: a backdrop
        filter would make this the box the fixed scrim is placed in.
    -->
    <div
        ref="barRoot"
        data-testid="search-filter-bar"
        class="sticky top-16 z-20 w-full"
    >
        <Transition
            enter-active-class="transition-opacity duration-200"
            enter-from-class="opacity-0"
            leave-active-class="transition-opacity duration-150"
            leave-to-class="opacity-0"
        >
            <div
                v-if="filtersOpen"
                data-testid="search-filters-scrim"
                class="fixed inset-0 bg-scrim/40"
                aria-hidden="true"
                @click="closeFilters"
            />
        </Transition>
        <div class="relative border-b border-accent-bg bg-primary-bg/95 backdrop-blur-md">
            <div class="page-container flex flex-col gap-3 px-4 py-3 landscape:px-6">
                <!-- Summary row: count and controls side by side; on narrow screens the count drops below. -->
                <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                    <p
                        data-testid="search-result-count"
                        aria-live="polite"
                        class="m-0 min-w-0 text-sm font-medium text-primary-text-muted portrait:order-last portrait:basis-full"
                    >
                        {{ countText }}
                    </p>
                    <!--
                        Three equal columns on a phone, so a long translation wraps inside its own button
                        instead of pushing the last one off screen.
                    -->
                    <div
                        class="flex shrink-0 items-center gap-2 portrait:grid portrait:w-full portrait:grid-cols-3
                               portrait:items-stretch"
                    >
                        <button
                            ref="filtersToggle"
                            type="button"
                            data-testid="search-filters-toggle"
                            :aria-expanded="filtersOpen"
                            aria-controls="search-filters"
                            class="btn btn-secondary btn-sm portrait:h-auto portrait:min-h-10 portrait:gap-1.5 portrait:px-2
                                   portrait:py-1.5 portrait:text-sm/tight portrait:whitespace-normal"
                            @click="toggleFilters"
                        >
                            <SVGFiltersIcon
                                class="size-4 fill-current"
                                aria-hidden="true"
                            />
                            {{ t('search.filters') }}
                            <span
                                v-if="activeFilterCount"
                                class="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary
                                       px-1.5 text-xs leading-none font-bold text-primary-text-inverted tabular-nums
                                       [text-box:trim-both_cap_alphabetic]"
                            >{{ activeFilterCount }}</span>
                            <SVGAccordionArrow
                                class="size-3 shrink-0 fill-current transition-transform portrait:hidden"
                                :class="filtersOpen ? 'rotate-180' : ''"
                                aria-hidden="true"
                            />
                        </button>
                        <!--
                            Near me sorts the results; it filters nothing. The browser is asked for a
                            position only from this tap, never on page load.
                        -->
                        <button
                            v-if="nearMe.isSupported"
                            type="button"
                            data-testid="search-near-me"
                            :aria-pressed="isSortedByDistance"
                            :aria-busy="isLocating"
                            aria-describedby="search-near-me-status"
                            class="btn btn-secondary btn-sm aria-pressed:border-primary aria-pressed:bg-primary/10 portrait:h-auto
                                   portrait:min-h-10 portrait:gap-1.5 portrait:px-2 portrait:py-1.5 portrait:text-sm/tight
                                   portrait:whitespace-normal"
                            @click="toggleNearMe"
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
                                    :class="isSortedByDistance ? 'fill-current' : ''"
                                />
                                <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                            </svg>
                            {{ t('search.nearMe') }}
                        </button>
                        <button
                            type="button"
                            data-testid="search-map-toggle"
                            :aria-pressed="showMap"
                            class="btn btn-secondary btn-sm portrait:h-auto portrait:min-h-10 portrait:gap-1.5 portrait:px-2
                                   portrait:py-1.5 portrait:text-sm/tight portrait:whitespace-normal"
                            @click="toggleMap"
                        >
                            <SVGMapPinIcon
                                class="size-4 stroke-current"
                                aria-hidden="true"
                            />
                            {{ showMap ? t('search.hideMap') : t('search.showMap') }}
                        </button>
                    </div>
                </div>

                <!--
                    What Near me is doing, and the privacy line. Polite live region: it reports
                    "finding", "sorted", or why it could not, without moving focus. It and the chips step
                    aside while the sheet is open, which shows every filter, so a phone keeps room for it.
                -->
                <div
                    id="search-near-me-status"
                    data-testid="search-near-me-status"
                    aria-live="polite"
                    class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
                    :class="nearMeMessage && !filtersOpen ? '' : 'sr-only'"
                >
                    <p
                        v-if="nearMeMessage"
                        class="m-0"
                        :class="nearMeFailed ? 'text-primary-text' : 'text-primary-text-muted'"
                    >
                        {{ nearMeMessage }}
                    </p>
                    <button
                        v-if="nearMeFailed"
                        type="button"
                        data-testid="search-near-me-choose-area"
                        class="font-medium text-primary underline-offset-2 hover:underline"
                        @click="chooseAreaInstead"
                    >
                        {{ t('search.nearMeChooseArea') }}
                    </button>
                </div>

                <SearchActiveFilterChips
                    v-show="!filtersOpen"
                    :chips="activeChips"
                    @remove="removeChip"
                    @clear="clearFromChips"
                />
            </div>
        </div>

        <!--
            The sheet: closed on arrival in every orientation; the chips above show what is in force.
            It hangs from the bar and its frame ends at the foot of the screen, so the footer stays in view
            whatever a phone's browser bars do. The frame lets taps through below a short sheet.
        -->
        <div
            v-show="filtersOpen"
            data-testid="search-filters-frame"
            class="pointer-events-none fixed inset-x-0 bottom-(--consent-banner-height,0px) flex flex-col landscape:px-6"
            :style="{ top: sheetTop }"
        >
            <form
                id="search-filters"
                data-testid="search-filters"
                :aria-label="t('search.filters')"
                class="page-container pointer-events-auto flex max-h-full min-h-0 flex-col overflow-hidden border-b
                       border-accent-bg bg-primary-bg shadow-overlay landscape:rounded-b-2xl landscape:border-x"
                @submit.prevent
            >
                <div
                    data-testid="search-filters-body"
                    class="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain p-4 landscape:px-6
                           landscape:py-5"
                >
                    <!-- Care by the two lists, or by typing. Both set the same filter. -->
                    <FilterSegments
                        v-model="careMode"
                        :legend="t('search.careSearchMode')"
                        :options="careModeOptions"
                        test-id="search-care-mode"
                    />
                    <div class="grid grid-cols-1 gap-3 xl:grid-cols-3 landscape:grid-cols-2">
                        <SearchCareSearch
                            v-if="careMode === CARE_MODE.SEARCH"
                            class="landscape:col-span-2"
                            :choices="careSearchChoices"
                            :facilities="searchResultsList"
                            :directory-loading="isLoading"
                            :directory-error="hasLoadError"
                            test-id-prefix="search"
                            @pick="pickCare"
                            @retry="reloadDirectory"
                        />
                        <div
                            v-if="careMode !== CARE_MODE.SEARCH"
                            class="min-w-0"
                        >
                            <label
                                for="search-specialty-group"
                                class="field-label"
                            >{{ t('home.searchSpecialtyLabel') }}</label>
                            <select
                                id="search-specialty-group"
                                v-model="specialtyGroup"
                                data-testid="search-specialty-group"
                                class="field"
                                @change="onFilterChange"
                            >
                                <option value="">
                                    {{ t('searchBar.allSpecialties') }}
                                </option>
                                <option
                                    v-for="option in specialtyGroupOptions"
                                    :key="option.code"
                                    :value="option.code"
                                >
                                    {{ option.displayText }}
                                </option>
                            </select>
                        </div>

                        <div
                            v-if="careMode !== CARE_MODE.SEARCH"
                            class="relative min-w-0"
                        >
                            <label
                                for="search-specialty"
                                class="field-label"
                            >{{ t('home.searchSubspecialtyLabel') }}</label>
                            <select
                                id="search-specialty"
                                v-model="careDetail"
                                data-testid="search-specialty"
                                class="field"
                                :disabled="!specialtyGroup"
                                @change="onFilterChange"
                            >
                                <option value="">
                                    {{ t('searchBar.allSubspecialties') }}
                                </option>
                                <!-- Care is a doctor's specialty or a clinic's service: either one matches. -->
                                <optgroup
                                    v-if="specialtyOptions.length"
                                    :label="t('searchBar.specialtiesGroup')"
                                >
                                    <option
                                        v-for="option in specialtyOptions"
                                        :key="option.code"
                                        :value="option.code"
                                    >
                                        {{ option.displayText }}
                                    </option>
                                </optgroup>
                                <optgroup
                                    v-if="careServiceOptions.length"
                                    :label="t('searchBar.careServicesGroup')"
                                >
                                    <option
                                        v-for="option in careServiceOptions"
                                        :key="option.code"
                                        :value="option.code"
                                        :data-testid="`search-care-service-${option.code}`"
                                    >
                                        {{ option.displayText }}
                                    </option>
                                </optgroup>
                            </select>
                            <!-- As with the city list: a disabled select takes no clicks, so this records the attempt. -->
                            <button
                                v-if="!specialtyGroup"
                                type="button"
                                class="absolute inset-0 cursor-not-allowed"
                                :aria-label="t('home.searchSubspecialtyLabel')"
                                @click="onSpecialtyFieldClick"
                            />
                        </div>

                        <div class="min-w-0">
                            <label
                                for="search-language"
                                class="field-label"
                            >{{ t('home.searchLanguageLabel') }}</label>
                            <select
                                id="search-language"
                                v-model="language"
                                data-testid="search-language"
                                class="field"
                                @change="onFilterChange"
                            >
                                <option value="">
                                    {{ t('home.searchAnyLanguage') }}
                                </option>
                                <option
                                    v-for="option in languageOptions"
                                    :key="option.code"
                                    :value="option.code"
                                >
                                    {{ languageName(option.code, locale) }}
                                </option>
                            </select>
                        </div>

                        <div class="min-w-0">
                            <label
                                for="search-region"
                                class="field-label"
                            >{{ t('home.searchAreaLabel') }}</label>
                            <select
                                id="search-region"
                                v-model="region"
                                data-testid="search-region"
                                class="field"
                                @change="onFilterChange"
                            >
                                <option value="">
                                    {{ t('home.searchAnyArea') }}
                                </option>
                                <option
                                    v-for="code in regionOptions"
                                    :key="code"
                                    :value="code"
                                >
                                    {{ t(REGION_LABEL_KEYS[code]) }}
                                </option>
                            </select>
                        </div>

                        <div class="min-w-0">
                            <label
                                for="search-area"
                                class="field-label"
                            >{{ t('home.searchPrefectureLabel') }}</label>
                            <select
                                id="search-area"
                                v-model="prefecture"
                                data-testid="search-area"
                                class="field"
                                @change="onFilterChange"
                            >
                                <option value="">
                                    {{ region ? t('home.searchAnyPrefectureInRegion') : t('home.searchAnyPrefecture') }}
                                </option>
                                <option
                                    v-for="entry in prefectureOptions"
                                    :key="entry.name"
                                    :value="entry.name.toLowerCase()"
                                >
                                    {{ prefectureOptionLabel(entry, locale) }}
                                </option>
                            </select>
                        </div>

                        <div class="relative min-w-0">
                            <label
                                for="search-city"
                                class="field-label"
                            >{{ t('home.searchCityLabel') }}</label>
                            <select
                                id="search-city"
                                v-model="city"
                                data-testid="search-city"
                                class="field"
                                :disabled="!prefecture"
                                @change="onFilterChange"
                            >
                                <option value="">
                                    {{ t('home.searchAnyCity') }}
                                </option>
                                <option
                                    v-for="option in cityOptions"
                                    :key="option.id"
                                    :value="option.slug"
                                >
                                    {{ locale === 'ja-JP' ? option.nameJa : option.nameEn }}
                                </option>
                            </select>
                            <!--
                                A disabled select does not receive clicks, so the attempt has to be a
                                control of its own. It only exists until a prefecture is chosen.
                            -->
                            <button
                                v-if="!prefecture"
                                type="button"
                                class="absolute inset-0 cursor-not-allowed"
                                :aria-label="t('home.searchCityLabel')"
                                @click="onCityFieldClick"
                            />
                        </div>
                    </div>

                    <div class="border-t border-accent-bg pt-5">
                        <SearchMoreFilters @change="onFilterChange" />
                    </div>
                </div>

                <!-- Always in reach at the foot of the sheet, however far its body scrolls. -->
                <div
                    class="flex shrink-0 items-center justify-between gap-3 border-t border-accent-bg px-4 pt-3
                           pb-[max(0.75rem,env(safe-area-inset-bottom))] landscape:px-6"
                >
                    <button
                        type="button"
                        data-testid="search-clear-filters"
                        class="btn btn-ghost btn-sm"
                        :class="hasFilters ? '' : 'invisible'"
                        :tabindex="hasFilters ? undefined : -1"
                        @click="clearFromBar"
                    >
                        {{ t('search.clearFilters') }}
                    </button>
                    <button
                        type="button"
                        data-testid="search-filters-done"
                        class="btn btn-primary btn-sm"
                        @click="closeFilters"
                    >
                        {{ showResultsText }}
                    </button>
                </div>
            </form>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SVGAccordionArrow from '@findadoc/web-base/assets/icons/accordion-arrow.svg'
import SVGFiltersIcon from '~/assets/icons/equalizer-icon.svg'
import SVGMapPinIcon from '@findadoc/web-base/assets/icons/map-pin-icon.svg'
import SearchActiveFilterChips from '~/components/search/SearchActiveFilterChips.vue'
import SearchMoreFilters from '~/components/search/SearchMoreFilters.vue'
import SearchCareSearch from '~/components/search/SearchCareSearch.vue'
import FilterSegments from '~/components/search/FilterSegments.vue'
import { useLocaleLink } from '~/composables/useLocaleLink'
import { facilityPath } from '@findadoc/web-base/utils/clinicPath'
import {
    CARE_SUGGESTION_KIND,
    careFilterForSuggestion,
    splitSearchWords,
    type CareSearchChoices,
    type CareSuggestion
} from '~/utils/careSearch'
import { NEAR_ME_STATUS, useNearMeStore } from '~/stores/nearMeStore'
import { useSearchResultsStore } from '~/stores/searchResultsStore'
import { NEAR_ME_SORT } from '@findadoc/web-base/utils/nearMe'
import { useSearchDirectory } from '~/composables/useSearchDirectory'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { localeDisplayOptions } from '@findadoc/web-base/stores/localeStore'
import { languageName } from '@findadoc/web-base/utils/languageName'
import { useUmami } from '~/composables/useUmamiTracking'
import {
    paymentFilterClickedProps,
    searchFilterFlags,
    segmentFilterClickedProps,
    trackFilterClicked
} from '~/utils/analyticsEvents'
import { SEARCHABLE_LANGUAGES, prefectureOptionLabel } from '~/utils/homeDirectory'
import { useFocusTrap } from '@findadoc/web-base/composables/useFocusTrap'
import { hubPlaceName } from '@findadoc/web-base/utils/hubLabels'
import { hasActiveFilters } from '@findadoc/web-base/utils/searchDirectory'
import {
    genderChipLabel,
    insuranceChipLabel,
    openTimeChipLabel,
    professionalTypeChipLabel
} from '~/utils/searchMoreFilterLabels'
import { DEFAULT_OPEN_TIME } from '@findadoc/web-base/utils/searchOpenTime'
import { paymentTypeLabel } from '@findadoc/web-base/utils/paymentOptions'
import {
    REGION_LABEL_KEYS,
    isJapanRegion,
    prefecturesInRegion,
    regionOfPrefecture,
    regionsWithPrefectures
} from '@findadoc/web-base/utils/japanRegions'
import { availableSpecialtyOptions } from '~/utils/directoryCoverage'
import {
    careAreaOptions,
    careServicesForArea,
    groupOfSpecialty,
    specialtiesForGroup
} from '@findadoc/web-base/utils/specialtyPicker'
import { CATEGORY_LABEL_KEYS } from '@findadoc/web-base/utils/specialtyLabelKeys'
import { CARE_SERVICE_LABEL_KEYS } from '@findadoc/web-base/utils/careServices'
import { useDirectoryCoverage } from '~/composables/useDirectoryCoverage'
import { CARE_SERVICES, isCareService } from '@findadoc/utils'
import type { Locale, Specialty, SpecialtyCategory } from '@findadoc/graphql'

const props = defineProps<{ showMap: boolean }>()
const emit = defineEmits<{ (e: 'update:showMap', value: boolean): void }>()

const { t, locale } = useI18n()
const searchResultsStore = useSearchResultsStore()
const {
    isLoading,
    isOffline,
    hasLoadError,
    reloadDirectory,
    totalResults,
    isSortedByDistance,
    offeredSpecialties,
    offeredCareServices,
    // Clinic names come from the results on screen, every filter applied, so a pick is a clinic listed there.
    searchResultsList
} = useSearchDirectory()
const nearMe = useNearMeStore()
const specialtiesStore = useSpecialtiesStore()
const { track } = useUmami()

/** The filter sheet: every filter, closed on arrival on every screen. */
const filtersOpen = ref(false)
const barRoot = ref<HTMLElement | null>(null)
const filtersToggle = ref<HTMLButtonElement | null>(null)

/*
 * The sheet starts under the bar and its frame is pinned to the bottom of the screen, so the body
 * scrolls inside and the footer is always in reach. No viewport units: a phone's URL bar changes
 * those as it slides. Measured from the bar, which grows when the chips wrap.
 */
const sheetTop = ref('100%')

function measureSheet() {
    const bottom = barRoot.value?.getBoundingClientRect().bottom
    if (bottom !== undefined) {
        sheetTop.value = `${Math.round(bottom)}px`
    }
}

/*
 * While the sheet is open it covers the results, so Tab stays in the bar and the sheet, and Escape
 * closes it. Focus starts on the toggle that opened it.
 */
useFocusTrap(barRoot, filtersOpen, { onEscape: closeFilters, initialFocus: filtersToggle })

/* While the sheet is open the page behind it holds still, as under any other overlay. */
watch(filtersOpen, async open => {
    document.documentElement.classList.toggle('overflow-hidden', open)
    if (open) {
        measureSheet()
        window.addEventListener('resize', measureSheet)
        window.visualViewport?.addEventListener('resize', measureSheet)
        // Again once the page has settled under the lock.
        await nextTick()
        requestAnimationFrame(measureSheet)
        return
    }
    stopSheetListeners()
})

function stopSheetListeners() {
    window.removeEventListener('resize', measureSheet)
    window.visualViewport?.removeEventListener('resize', measureSheet)
}

onBeforeUnmount(() => {
    document.documentElement.classList.remove('overflow-hidden')
    stopSheetListeners()
})

onMounted(async () => {
    /*
     * A `?sort=near` link sorts on arrival only when the browser already allows location here,
     * so asking shows no prompt. Anyone else gets the button, and the prompt comes from a tap.
     */
    await nearMe.checkPermission()
    if (searchResultsStore.sort === NEAR_ME_SORT && nearMe.permissionGranted && !nearMe.position) {
        await nearMe.locate()
    }
})

/*
 * The same three controls as the homepage entry form, plus a city list from the city table,
 * bound straight to the store. Results are derived from the filters, so a change applies as
 * soon as it is made — no Search button.
 */
const specialty = computed(() => searchResultsStore.selectedSpecialties?.[0] ?? '')

const careService = computed(() => searchResultsStore.selectedCareServices?.[0])

/*
 * The second step answers the care area with a specialty or a service. They never collide as
 * codes, so one select holds both, and picking one clears the other.
 */
const careDetail = computed({
    get: () => specialty.value || careService.value || '',
    set: (value: string) => {
        searchResultsStore.selectedCareServices = isCareService(value) ? [value] : undefined
        searchResultsStore.selectedSpecialties = value && !isCareService(value) ? [value as Specialty] : undefined
    }
})

/*
 * The group comes first, like a prefecture before a city. A link with only `?specialty=`
 * shows that specialty's group. Changing the group clears the specialty.
 */
const specialtyGroup = computed({
    get: () => searchResultsStore.selectedSpecialtyGroup ?? groupOfSpecialty(specialty.value as Specialty | '') ?? '',
    set: value => {
        searchResultsStore.selectedSpecialtyGroup = (value || undefined) as SpecialtyCategory | undefined
        searchResultsStore.selectedSpecialties = undefined
        searchResultsStore.selectedCareServices = undefined
    }
})

const language = computed({
    get: () => searchResultsStore.selectedLanguages?.[0] ?? '',
    set: value => {
        searchResultsStore.selectedLanguages = value ? [value as Locale] : undefined
    }
})

/*
 * Region, then prefecture, then city. A link with only `?prefecture=` shows that prefecture's
 * region. Changing the region clears the prefecture and city below it; picking a prefecture
 * records its region, so clearing the prefecture again falls back to the whole region.
 */
const region = computed({
    get: () => searchResultsStore.selectedRegion ?? regionOfPrefecture(searchResultsStore.selectedPrefecture) ?? '',
    set: value => {
        searchResultsStore.selectedRegion = isJapanRegion(value) ? value : undefined
        searchResultsStore.selectedPrefecture = undefined
        searchResultsStore.selectedCity = undefined
    }
})

const prefecture = computed({
    get: () => searchResultsStore.selectedPrefecture?.toLowerCase() ?? '',
    set: value => {
        searchResultsStore.selectedPrefecture = value || undefined
        searchResultsStore.selectedCity = undefined
        const prefectureRegion = regionOfPrefecture(value)
        if (prefectureRegion !== undefined) {
            searchResultsStore.selectedRegion = prefectureRegion
        }
    }
})

const city = computed({
    get: () => searchResultsStore.selectedCity ?? '',
    set: value => {
        searchResultsStore.selectedCity = value || undefined
    }
})

const {
    prefectures,
    cities: cityOptions,
    specialties: coverageSpecialties
} = useDirectoryCoverage(prefecture)

// Specialties the prefecture coverage lists and a doctor matching every other filter has. Either one alone
// while the other is still loading.
const availableSpecialties = computed(() => {
    const offered = offeredSpecialties.value
    const coverage = coverageSpecialties.value
    if (!offered || !coverage) {
        return offered ?? coverage
    }
    return offered.filter(code => coverage.includes(code))
})

const regionOptions = computed(() => regionsWithPrefectures(prefectures.value, region.value || undefined))

const prefectureOptions = computed(() => prefecturesInRegion(prefectures.value, region.value || undefined))

const specialtyGroupOptions = computed(() => careAreaOptions(
    code => t(CATEGORY_LABEL_KEYS[code]),
    availableSpecialties.value,
    offeredCareServices.value,
    specialtyGroup.value || undefined
))

const careServiceOptions = computed(() => careServicesForArea(
    (specialtyGroup.value || undefined) as SpecialtyCategory | undefined,
    offeredCareServices.value,
    careService.value
).map(code => ({ code, displayText: t(CARE_SERVICE_LABEL_KEYS[code]) })))

const specialtyOptions = computed(() => specialtiesForGroup(
    availableSpecialtyOptions(
        specialtiesStore.specialtyDisplayOptions,
        availableSpecialties.value,
        specialty.value as Specialty | ''
    ),
    specialtyGroup.value || undefined
))

const languageOptions = computed(() =>
    SEARCHABLE_LANGUAGES
        .map(code => localeDisplayOptions.find(option => option.code === code))
        .filter((option): option is NonNullable<typeof option> => !!option))

const hasFilters = computed(() => hasActiveFilters(searchResultsStore.filters))

/** How the sheet asks for care: the two lists, or one box to type in. Not kept in the URL. */
const CARE_MODE = { BROWSE: 'browse', SEARCH: 'search' } as const
const careMode = ref<string>(CARE_MODE.BROWSE)
const careModeOptions = computed(() => [
    { value: CARE_MODE.BROWSE, label: t('search.careSearchModeBrowse') },
    { value: CARE_MODE.SEARCH, label: t('search.careSearchModeSearch') }
])
const { linkTo } = useLocaleLink()

/* The box suggests only the care the Browse lists offer, so a pick never empties the results. */
const careSearchChoices = computed((): CareSearchChoices => ({
    areas: specialtyGroupOptions.value.map(option => ({ code: option.code, label: option.displayText })),
    specialties: availableSpecialtyOptions(specialtiesStore.specialtyDisplayOptions, availableSpecialties.value, '')
        .map(option => ({ code: option.code, label: option.displayText })),
    services: CARE_SERVICES
        .filter(code => offeredCareServices.value.has(code))
        .map(code => ({ code, label: t(CARE_SERVICE_LABEL_KEYS[code]) })),
    symptomLabel: key => t(`symptoms.${key}`),
    symptomWords: key => splitSearchWords(t(`symptomSearchWords.${key}`))
}))

/**
 * Care sets the filter and goes back to the lists, which now show it. Focus goes to the "Choose from a list"
 * choice, not to a list: focusing a <select> on a phone opens its picker. A clinic opens its page.
 */
async function pickCare(suggestion: CareSuggestion) {
    track('Care search picked', { kind: suggestion.kind })
    if (suggestion.kind === CARE_SUGGESTION_KIND.CLINIC) {
        closeFilters()
        await navigateTo(linkTo(facilityPath(suggestion.facility)))
        return
    }
    const filter = careFilterForSuggestion(suggestion, searchResultsStore.selectedSpecialtyGroup)
    searchResultsStore.selectedSpecialtyGroup = filter.specialtyGroup
    searchResultsStore.selectedSpecialties = filter.specialties
    searchResultsStore.selectedCareServices = filter.careServices
    onFilterChange()
    careMode.value = CARE_MODE.BROWSE
    await nextTick()
    document.querySelector<HTMLInputElement>('[data-testid="search-care-mode-browse"] input')?.focus()
}

function toggleFilters() {
    filtersOpen.value = !filtersOpen.value
    if (filtersOpen.value) track('Filters opened')
}

/** Back to the results, with focus on the toggle that opened the sheet. */
function closeFilters() {
    if (!filtersOpen.value) return
    filtersOpen.value = false
    filtersToggle.value?.focus()
}

function toggleMap() {
    const next = !props.showMap
    emit('update:showMap', next)
    track('Map toggled', { state: next ? 'shown' : 'hidden' })
}

const isLocating = computed(() => nearMe.status === NEAR_ME_STATUS.LOCATING)
const nearMeFailed = computed(() => nearMe.status === NEAR_ME_STATUS.DENIED
  || nearMe.status === NEAR_ME_STATUS.UNAVAILABLE)

const nearMeMessage = computed(() => {
    switch (nearMe.status) {
        case NEAR_ME_STATUS.LOCATING: return t('search.nearMeLocating')
        case NEAR_ME_STATUS.DENIED: return t('search.nearMeDenied')
        case NEAR_ME_STATUS.UNAVAILABLE: return t('search.nearMeUnavailable')
        default: return isSortedByDistance.value ? t('search.nearMeSorted') : ''
    }
})

/**
 * On: ask for a position (or reuse the one from earlier in this visit) and sort by it.
 * Off: back to directory order. The position stays in memory, so turning it on again is instant.
 */
async function toggleNearMe() {
    // Not disabled while waiting, so focus stays on the button; a second tap just waits too.
    if (isLocating.value) return
    if (isSortedByDistance.value) {
        searchResultsStore.sort = undefined
        track('Near me', { result: 'off' })
        return
    }

    const position = nearMe.position ?? await nearMe.locate()
    if (position) {
        searchResultsStore.sort = NEAR_ME_SORT
        track('Near me', { result: 'located' })
        return
    }
    track('Near me', { result: nearMe.status === NEAR_ME_STATUS.DENIED ? 'denied' : 'unavailable' })
}

/** Without a location, the area filter is the way to find what is close. */
async function chooseAreaInstead() {
    filtersOpen.value = true
    await nextTick()
    document.getElementById('search-region')?.focus()
}

function onFilterChange() {
    track('Filters changed', searchFilterFlags(searchResultsStore.filters))
}

function onSpecialtyFieldClick() {
    if (specialtyGroup.value) return
    track('Filter unavailable', { control: 'specialty' })
}

function onCityFieldClick() {
    if (prefecture.value) return
    track('Filter unavailable', { control: 'city' })
}

function clearFromBar() {
    searchResultsStore.clearFilters()
    track('Filters cleared', { from: 'filter_bar' })
}

function clearFromChips() {
    searchResultsStore.clearFilters()
    track('Filters cleared', { from: 'filter_chips' })
}

const CHIP = {
    SPECIALTY: 'specialty',
    LANGUAGE: 'language',
    AREA: 'area',
    CITY: 'city',
    TYPE: 'type',
    GENDER: 'gender',
    INSURANCE: 'insurance',
    OPEN: 'open',
    PAYMENT: 'payment-'
} as const

/** The main filters' chips, in the order of the controls. */
function mainChips(): { key: string, label: string | undefined }[] {
    const prefectureEntry = prefectures.value.find(entry => entry.name.toLowerCase() === prefecture.value)
    const cityEntry = cityOptions.value.find(option => option.slug === city.value)
    // A specialty names its group already, so the group is shown only on its own.
    const specialtyOption = specialtyOptions.value.find(option => option.code === specialty.value)
      ?? careServiceOptions.value.find(option => option.code === careService.value)
    const groupOption = specialtyGroupOptions.value.find(option => option.code === specialtyGroup.value)
    // Likewise a prefecture names its region, so the region is shown only on its own.
    const prefectureLabel = prefectureEntry && hubPlaceName(prefectureEntry.name, prefectureEntry.nameJa, locale.value)
    const regionLabel = isJapanRegion(region.value) ? t(REGION_LABEL_KEYS[region.value]) : undefined
    return [
        { key: CHIP.SPECIALTY, label: specialtyOption?.displayText ?? groupOption?.displayText },
        { key: CHIP.LANGUAGE, label: language.value ? languageName(language.value, locale.value) : undefined },
        { key: CHIP.AREA, label: prefectureLabel ?? regionLabel },
        // A city from a link with no prefecture has no options loaded; its slug still names the chip.
        {
            key: CHIP.CITY,
            label: cityEntry ? hubPlaceName(cityEntry.nameEn, cityEntry.nameJa, locale.value) : city.value || undefined
        }
    ]
}

/** One chip per filter in force: the main filters, then the more filters. */
const activeChips = computed(() => {
    const store = searchResultsStore
    const chips = [
        ...mainChips(),
        {
            key: CHIP.TYPE,
            label: store.selectedProfessionalType ? professionalTypeChipLabel(store.selectedProfessionalType, t) : undefined
        },
        { key: CHIP.GENDER, label: store.selectedGender ? genderChipLabel(store.selectedGender, t) : undefined },
        { key: CHIP.INSURANCE, label: store.selectedInsurance ? insuranceChipLabel(store.selectedInsurance, t) : undefined },
        { key: CHIP.OPEN, label: openTimeChipLabel(store.selectedOpenTime, t) },
        ...(store.selectedPayments ?? []).map(type => ({ key: `${CHIP.PAYMENT}${type}`, label: paymentTypeLabel(type, t) }))
    ]
    return chips.filter((chip): chip is { key: string, label: string } => !!chip.label)
})

/*
 * One per chip, so the badge and the chips always agree. A prefecture names its region and a
 * specialty its group, so neither counts twice.
 */
const activeFilterCount = computed(() => activeChips.value.length)

/** Removing the area chip clears the whole place: region, prefecture, and city. */
function removeChip(key: string) {
    removeChipFilter(key)
    onFilterChange()
}

function removeChipFilter(key: string) {
    const store = searchResultsStore
    switch (key) {
        case CHIP.SPECIALTY:
            store.selectedSpecialtyGroup = undefined
            store.selectedSpecialties = undefined
            store.selectedCareServices = undefined
            break
        case CHIP.LANGUAGE:
            store.selectedLanguages = undefined
            break
        case CHIP.AREA:
            store.selectedRegion = undefined
            store.selectedPrefecture = undefined
            store.selectedCity = undefined
            break
        case CHIP.CITY:
            store.selectedCity = undefined
            break
        case CHIP.TYPE:
            trackFilterClicked(segmentFilterClickedProps('type', store.selectedProfessionalType, undefined, 'filter_chips'))
            store.selectedProfessionalType = undefined
            break
        case CHIP.GENDER:
            trackFilterClicked(segmentFilterClickedProps('gender', store.selectedGender, undefined, 'filter_chips'))
            store.selectedGender = undefined
            break
        case CHIP.INSURANCE:
            trackFilterClicked(segmentFilterClickedProps('insurance', store.selectedInsurance, undefined, 'filter_chips'))
            store.selectedInsurance = undefined
            break
        case CHIP.OPEN:
            store.selectedOpenTime = DEFAULT_OPEN_TIME
            break
        default:
            removePaymentChip(key)
    }
}

function removePaymentChip(key: string) {
    const before = searchResultsStore.selectedPayments ?? []
    const remaining = before.filter(type => `${CHIP.PAYMENT}${type}` !== key)
    searchResultsStore.selectedPayments = remaining.length ? remaining : undefined
    trackFilterClicked(paymentFilterClickedProps(before, remaining, 'filter_chips'))
}

const showResultsText = computed(() => t('search.showResults', totalResults.value))

const countText = computed(() => {
    if (isLoading.value) return t('search.loading')
    if (hasLoadError.value || isOffline.value) return ''
    return t('searchBar.resultsFound', totalResults.value)
})
</script>
