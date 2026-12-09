<template>
    <!--
        One box for care or a clinic name (#431). The ARIA combobox pattern: focus stays in the box, arrow
        keys move through the suggestions, Enter picks, and Escape closes the list before it closes the sheet.
        What is typed stays on this page: no request, no URL, no analytics.
    -->
    <div class="relative min-w-0">
        <label
            :for="inputId"
            class="field-label"
        >{{ t('search.careSearchLabel') }}</label>
        <div class="relative">
            <input
                :id="inputId"
                v-model="text"
                data-testid="search-care-text"
                type="search"
                role="combobox"
                class="field"
                autocomplete="off"
                enterkeyhint="search"
                maxlength="100"
                aria-autocomplete="list"
                :aria-expanded="listOpen"
                :aria-controls="listId"
                :aria-activedescendant="activeIndex >= 0 ? optionId(activeIndex) : undefined"
                :aria-describedby="hintId"
                :placeholder="t('search.careSearchPlaceholder')"
                @keydown="onKeydown"
                @focus="dismissed = false"
                @blur="dismissed = true"
            >
            <div
                v-show="listOpen"
                :id="listId"
                data-testid="search-care-suggestions"
                role="listbox"
                :aria-label="t('search.careSearchLabel')"
                class="absolute inset-x-0 top-full z-10 mt-1 flex max-h-80 flex-col gap-1 overflow-y-auto rounded-md border
                       border-accent-bg bg-primary-bg p-1 shadow-overlay"
            >
                <div
                    v-for="group in groups"
                    :key="group.key"
                    role="group"
                    :aria-labelledby="`${listId}-${group.key}`"
                >
                    <p
                        :id="`${listId}-${group.key}`"
                        class="m-0 px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-primary-text-muted uppercase"
                    >
                        {{ group.heading }}
                    </p>
                    <!-- The keyboard stays in the box (aria-activedescendant), so an option takes only the pointer. -->
                    <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events -->
                    <div
                        v-for="row in group.rows"
                        :id="optionId(row.index)"
                        :key="optionId(row.index)"
                        role="option"
                        :aria-selected="row.index === activeIndex"
                        :data-testid="`search-care-option-${row.testKey}`"
                        class="flex cursor-pointer flex-col rounded-md px-3 py-2 aria-selected:bg-secondary-bg"
                        @mousedown.prevent
                        @mousemove="activeIndex = row.index"
                        @click="pick(row.index)"
                    >
                        <span class="font-semibold text-primary-text">{{ row.label }}</span>
                        <span
                            v-if="row.detail"
                            class="text-sm text-primary-text-muted"
                        >{{ row.detail }}</span>
                    </div>
                </div>
            </div>
        </div>
        <p
            :id="hintId"
            class="field-hint"
        >
            {{ t('search.careSearchHint') }}
        </p>
        <p
            class="sr-only"
            aria-live="polite"
        >
            {{ announcement }}
        </p>
        <p
            v-if="searching && !suggestions.length"
            data-testid="search-care-no-match"
            class="field-hint"
        >
            {{ directoryLoading ? t('search.careSearchLoading') : t('search.careSearchNoMatch') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Facility, SpecialtyCategory } from '@findadoc/graphql'
import {
    CARE_SUGGESTION_KIND,
    careSearchSuggestions,
    isCareSearchText,
    type CareSearchChoices,
    type CareSuggestion
} from '~/utils/careSearch'
import { CATEGORY_LABEL_KEYS } from '~/utils/specialtyLabelKeys'
import { hubPlaceName } from '~/utils/hubLabels'

const props = defineProps<{
    choices: CareSearchChoices
    facilities: readonly Facility[]
    directoryLoading: boolean
}>()

const emit = defineEmits<{ (e: 'pick', suggestion: CareSuggestion): void }>()

const { t, locale } = useI18n()
const inputId = `search-care-text-${useId()}`
const listId = `${inputId}-list`
const hintId = `${inputId}-hint`

const text = ref('')
const activeIndex = ref(-1)
// The list hides while focus is elsewhere or after Escape, and comes back on the next keystroke.
const dismissed = ref(false)

function clinicLabel(facility: Facility): string {
    return locale.value === 'ja-JP' ? facility.nameJa || facility.nameEn : facility.nameEn || facility.nameJa
}

const searching = computed(() => isCareSearchText(text.value))
const suggestions = computed(() => careSearchSuggestions(text.value, props.choices, props.facilities, clinicLabel))
const listOpen = computed(() => !dismissed.value && suggestions.value.length > 0)

watch(text, () => {
    dismissed.value = false
    activeIndex.value = -1
})

function optionId(index: number): string {
    return `${listId}-option-${index}`
}

/** "Doctor specialty · Dental", without the area when it repeats the label (皮膚科 · 皮膚科). */
function withArea(kind: string, suggestion: { label: string, area: SpecialtyCategory }): string {
    const area = t(CATEGORY_LABEL_KEYS[suggestion.area])
    return area === suggestion.label ? kind : `${kind} · ${area}`
}

function detail(suggestion: CareSuggestion): string {
    switch (suggestion.kind) {
        case CARE_SUGGESTION_KIND.AREA:
            return t('search.careSearchKindArea')
        case CARE_SUGGESTION_KIND.SPECIALTY:
            return withArea(t('search.careSearchKindSpecialty'), suggestion)
        case CARE_SUGGESTION_KIND.SERVICE:
            return withArea(t('search.careSearchKindService'), suggestion)
        default: {
            const address = suggestion.facility.contact?.address
            if (!address) return ''
            const city = address.cityEn ? hubPlaceName(address.cityEn, address.cityJa, locale.value) : ''
            const prefecture = address.prefectureEn ? hubPlaceName(address.prefectureEn, address.prefectureJa, locale.value) : ''
            return [city, prefecture].filter(Boolean).join(', ')
        }
    }
}

function testKey(suggestion: CareSuggestion): string {
    return suggestion.kind === CARE_SUGGESTION_KIND.CLINIC ? `clinic-${suggestion.facility.id}` : suggestion.code
}

/** Care first, then clinics, each under its heading. Indexes run through both, for the arrow keys. */
const groups = computed(() => {
    const rows = suggestions.value.map((suggestion, index) => ({
        index,
        label: suggestion.label,
        detail: detail(suggestion),
        testKey: testKey(suggestion),
        isClinic: suggestion.kind === CARE_SUGGESTION_KIND.CLINIC
    }))
    return [
        { key: 'care', heading: t('search.careSearchCareGroup'), rows: rows.filter(row => !row.isClinic) },
        { key: 'clinics', heading: t('search.careSearchClinicsGroup'), rows: rows.filter(row => row.isClinic) }
    ].filter(group => group.rows.length)
})

const announcement = computed(() => {
    if (!searching.value) return ''
    if (suggestions.value.length) return t('search.careSearchCount', suggestions.value.length)
    return props.directoryLoading ? t('search.careSearchLoading') : t('search.careSearchNoMatch')
})

function move(step: number) {
    const count = suggestions.value.length
    if (!count) return
    dismissed.value = false
    // From no row, Down goes to the first and Up to the last.
    const from = activeIndex.value < 0 ? (step > 0 ? -1 : count) : activeIndex.value
    activeIndex.value = (from + step + count) % count
}

function onKeydown(event: KeyboardEvent) {
    switch (event.key) {
        case 'ArrowDown':
            event.preventDefault()
            move(1)
            break
        case 'ArrowUp':
            event.preventDefault()
            move(-1)
            break
        case 'Enter':
            event.preventDefault()
            if (listOpen.value) pick(Math.max(activeIndex.value, 0))
            break
        case 'Escape':
            // The first Escape closes the list; the next one reaches the sheet and closes it.
            if (listOpen.value) {
                event.stopPropagation()
                dismissed.value = true
                activeIndex.value = -1
            }
            break
        default:
    }
}

function pick(index: number) {
    const suggestion = suggestions.value[index]
    if (!suggestion) return
    text.value = ''
    emit('pick', suggestion)
}
</script>
