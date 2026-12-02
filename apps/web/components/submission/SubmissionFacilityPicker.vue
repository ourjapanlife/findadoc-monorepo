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
                for="submit-facility-name"
                class="sr-only"
            >{{ t('submitPage.facilityName') }}</label>
            <input
                id="submit-facility-name"
                v-model="name"
                data-testid="submit-input-facility"
                type="text"
                class="field"
                autocomplete="off"
                :maxlength="FACILITY_NAME_MAX_LENGTH"
                :placeholder="t('submitPage.facilityName')"
                aria-describedby="submit-facility-hint"
                :aria-invalid="invalid ? 'true' : undefined"
                @blur="emit('blur')"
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
            <p
                v-else-if="showNoMatch"
                data-testid="submit-facility-no-match"
                class="field-hint"
            >
                {{ t('submitPage.facilityNoMatch') }}
            </p>
        </div>
    </fieldset>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { isJapaneseLocale } from '~/utils/activeLocale'
import { searchDirectoryFacilities, type ExistingFacilityMatch } from '~/utils/existingFacility'

/**
 * Where the submitted doctor works. A visitor picks one of our facilities, or keeps what they
 * typed as the facility's name. A Maps link next to it stays optional.
 */
defineProps<{
    invalid?: boolean
}>()
const emit = defineEmits<{ blur: [] }>()

const selected = defineModel<ExistingFacilityMatch | null>('selected', { required: true })
const name = defineModel<string>('name', { required: true })

const { t, locale } = useI18n()

/** The API refuses a longer typed name. */
const FACILITY_NAME_MAX_LENGTH = 200
const SEARCH_MIN_LENGTH = 2
const SEARCH_DELAY_MS = 300

const suggestions = ref<ExistingFacilityMatch[]>([])
const searchedText = ref('')
let searchRequest = 0
let searchTimer: ReturnType<typeof setTimeout> | undefined

const showNoMatch = computed(() =>
    searchedText.value !== '' && searchedText.value === name.value.trim() && suggestions.value.length === 0)
const suggestionsAnnouncement = computed(() => {
    if (suggestions.value.length) return t('submitPage.facilitySuggestionsCount', { n: suggestions.value.length })
    return showNoMatch.value ? t('submitPage.facilityNoMatch') : ''
})

function facilityLabel(facility: ExistingFacilityMatch): string {
    const japanese = isJapaneseLocale(locale.value)
    return (japanese ? facility.nameJa : facility.nameEn) || facility.nameEn || facility.nameJa
}

function facilityPlace(facility: ExistingFacilityMatch): string {
    return [facility.cityEn, facility.prefectureEn].filter(Boolean).join(', ')
}

function choose(facility: ExistingFacilityMatch) {
    selected.value = facility
    suggestions.value = []
    searchedText.value = ''
}

function clearSelection() {
    selected.value = null
}

async function search(text: string) {
    const request = ++searchRequest
    try {
        const results = await searchDirectoryFacilities(text)
        if (request !== searchRequest) return
        suggestions.value = results
        searchedText.value = text
    } catch (error) {
        if (request !== searchRequest) return
        console.error('Searching the directory for a facility failed', error)
        suggestions.value = []
        searchedText.value = ''
    }
}

watch(name, value => {
    if (searchTimer) clearTimeout(searchTimer)
    const text = value.trim()
    if (text.length < SEARCH_MIN_LENGTH) {
        searchRequest++
        suggestions.value = []
        searchedText.value = ''
        return
    }
    searchTimer = setTimeout(() => {
        void search(text)
    }, SEARCH_DELAY_MS)
})

onUnmounted(() => {
    if (searchTimer) clearTimeout(searchTimer)
})
</script>
