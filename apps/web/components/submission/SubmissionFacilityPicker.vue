<template>
    <fieldset
        class="m-0 flex min-w-0 flex-col gap-3 border-0 p-0"
        data-testid="submit-facility"
    >
        <legend class="field-label">
            {{ t('submitPage.facilityHeading') }}
        </legend>
        <p
            id="submit-facility-hint"
            class="field-hint mt-0"
        >
            {{ t('submitPage.facilityHint') }}
        </p>

        <div
            v-if="selected"
            data-testid="submit-facility-selected"
            class="flex flex-wrap items-center justify-between gap-3 rounded-md border border-accent-bg p-3"
        >
            <div class="flex min-w-0 flex-col">
                <span class="font-semibold text-primary-text">{{ facilityLabel(selected) }}</span>
                <span
                    v-if="facilityPlace(selected)"
                    class="text-sm text-primary-text-muted"
                >{{ facilityPlace(selected) }}</span>
            </div>
            <button
                ref="changeButton"
                type="button"
                class="btn btn-secondary btn-sm"
                data-testid="submit-facility-clear"
                @click="clearSelection"
            >
                {{ t('submitPage.facilityChange') }}
            </button>
        </div>

        <div v-else>
            <label
                for="submit-facility-search"
                class="sr-only"
            >{{ t('submitPage.facilityName') }}</label>
            <input
                id="submit-facility-search"
                ref="searchInput"
                v-model="searchText"
                data-testid="submit-input-facility"
                type="search"
                class="field"
                autocomplete="off"
                maxlength="100"
                :placeholder="t('submitPage.facilityName')"
                :aria-describedby="invalid && errorId ? `submit-facility-hint ${errorId}` : 'submit-facility-hint'"
                :aria-invalid="invalid ? 'true' : undefined"
            >
            <p
                class="sr-only"
                aria-live="polite"
            >
                {{ suggestionsAnnouncement }}
            </p>
            <ul
                v-if="suggestions.length"
                data-testid="submit-facility-suggestions"
                class="mt-2 flex flex-col gap-1 rounded-md border border-accent-bg p-1"
                :aria-label="t('submitPage.facilitySuggestions')"
            >
                <li
                    v-for="facility in suggestions"
                    :key="facility.id"
                >
                    <button
                        type="button"
                        class="flex w-full flex-col items-start rounded-md px-3 py-2 text-left hover:bg-secondary-bg
                               focus-visible:bg-secondary-bg"
                        :data-testid="`submit-facility-option-${facility.id}`"
                        @click="choose(facility)"
                    >
                        <span class="font-semibold text-primary-text">{{ facilityLabel(facility) }}</span>
                        <span
                            v-if="facilityPlace(facility)"
                            class="text-sm text-primary-text-muted"
                        >{{ facilityPlace(facility) }}</span>
                    </button>
                </li>
            </ul>
            <div
                v-else-if="isSearching && directoryFailed"
                data-testid="submit-facility-load-error"
                class="field-hint flex flex-wrap items-center gap-2"
            >
                <span>{{ t('submitPage.facilityLoadError') }}</span>
                <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    data-testid="submit-facility-retry"
                    @click="retryDirectory"
                >
                    {{ t('submitPage.facilityRetry') }}
                </button>
            </div>
            <p
                v-else-if="isSearching && directoryOffline"
                data-testid="submit-facility-offline"
                role="status"
                class="field-hint"
            >
                {{ t('search.offline') }}
            </p>
            <p
                v-else-if="isSearching && directoryLoading"
                data-testid="submit-facility-loading"
                class="field-hint"
            >
                {{ t('submitPage.facilityLoading') }}
            </p>
            <p
                v-else-if="isSearching && !searchPending"
                data-testid="submit-facility-no-match"
                class="field-hint"
            >
                {{ t('submitPage.facilityNoMatch') }}
            </p>
        </div>
    </fieldset>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import { kanjiPlaceName, usesKanjiPlaceNames } from '@findadoc/web-base/utils/hubLabels'
import { existingFacilityFromDirectory, type ExistingFacilityMatch } from '@findadoc/web-base/utils/existingFacility'
import {
    DIRECTORY_FACILITY_SEARCH_MIN_LENGTH,
    matchDirectoryFacilities,
    normalizeFacilitySearchText
} from '~/utils/directoryFacilityMatch'
import { useDebouncedText } from '~/composables/useDebouncedText'
import { useSearchDirectoryQuery } from '@findadoc/web-base/composables/useSearchDirectoryQuery'

/**
 * Where the submitted doctor works: one of our facilities. When it is not listed, the
 * visitor pastes its Google Maps link in the field below instead.
 *
 * The suggestions come from the public directory /search already loads and caches, filtered
 * in the browser. Typing sends no request, so the field cannot be used to hammer the API, and
 * it only offers facilities a visitor can already see on /search.
 */
defineProps<{
    invalid?: boolean
    /** The id of the parent's error message, so the input's description includes it while invalid. */
    errorId?: string
}>()

const selected = defineModel<ExistingFacilityMatch | null>('selected', { required: true })

const { t, locale } = useI18n()
const searchInput = ref<HTMLInputElement | null>(null)
const changeButton = ref<HTMLButtonElement | null>(null)
// Loaded on the first search, not on every visit to the form.
const wantsDirectory = ref(false)
const directory = useSearchDirectoryQuery({ enabled: wantsDirectory })

const searchText = ref('')
// Matching is local, so the delay only keeps the list from flickering while someone types.
const { debounced: debouncedText, pending: searchPending } = useDebouncedText(searchText)
watch(searchText, value => {
    if (normalizeFacilitySearchText(value).length >= DIRECTORY_FACILITY_SEARCH_MIN_LENGTH) wantsDirectory.value = true
})

const isSearching = computed(() =>
    normalizeFacilitySearchText(debouncedText.value).length >= DIRECTORY_FACILITY_SEARCH_MIN_LENGTH)
// Offline, vue-query pauses the read: say so instead of loading for ever.
const directoryOffline = computed(() => directory.data.value === undefined && directory.fetchStatus.value === 'paused')
const directoryLoading = computed(() => directory.data.value === undefined && !directory.isError.value
  && !directoryOffline.value)
// Only a directory that never loaded is an error. "Not listed" needs a list to look in.
const directoryFailed = computed(() => directory.data.value === undefined && directory.isError.value)
const suggestions = computed(() => matchDirectoryFacilities(directory.data.value?.facilities ?? [], debouncedText.value)
    .map(existingFacilityFromDirectory))
const suggestionsAnnouncement = computed(() => {
    if (!isSearching.value) return ''
    if (suggestions.value.length) return t('submitPage.facilitySuggestionsCount', { n: suggestions.value.length })
    if (directoryFailed.value) return t('submitPage.facilityLoadError')
    if (directoryOffline.value) return t('search.offline')
    if (directoryLoading.value) return t('submitPage.facilityLoading')
    // "Not listed" waits for the pause: until then it would describe text that is no longer in the box.
    return searchPending.value ? '' : t('submitPage.facilityNoMatch')
})

function retryDirectory() {
    void directory.refetch()
}

function facilityLabel(facility: ExistingFacilityMatch): string {
    const japanese = isJapaneseLocale(locale.value)
    return (japanese ? facility.nameJa : facility.nameEn) || facility.nameEn || facility.nameJa
}

/** 東京都港区 on Japanese and Chinese pages, "Minato, Tokyo" elsewhere or when a kanji name is missing. */
function facilityPlace(facility: ExistingFacilityMatch): string {
    if (usesKanjiPlaceNames(String(locale.value)) && facility.prefectureJa && facility.cityJa) {
        return kanjiPlaceName(`${facility.prefectureJa}${facility.cityJa}`, String(locale.value))
    }
    return [facility.cityEn, facility.prefectureEn].filter(Boolean).join(', ')
}

// Picking or clearing swaps the search for the chosen facility, so focus moves with it instead of dropping to the page.
async function choose(facility: ExistingFacilityMatch) {
    selected.value = facility
    searchText.value = ''
    await nextTick()
    changeButton.value?.focus()
}

async function clearSelection() {
    selected.value = null
    await nextTick()
    searchInput.value?.focus()
}
</script>
