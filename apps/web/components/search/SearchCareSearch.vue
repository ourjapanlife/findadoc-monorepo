<template>
    <!--
        One box for a symptom, care, or a clinic name. The ARIA combobox pattern: focus stays in
        the box, arrow keys move through the suggestions, Enter picks, and Escape closes the list before it
        closes the sheet. Matching waits for a pause in typing. What is typed stays on this page: no request,
        no URL, no analytics.
    -->
    <div
        ref="root"
        class="relative min-w-0"
        @focusout="onFocusOut"
        @keydown.esc="onLinkEscape"
    >
        <label
            :for="inputId"
            class="field-label"
        >{{ t('search.careSearchLabel') }}</label>
        <div class="relative">
            <input
                :id="inputId"
                ref="input"
                v-model="text"
                :data-testid="`${testIdPrefix}-care-text`"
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
            >
            <div
                v-show="panelOpen"
                class="absolute inset-x-0 top-full z-10 mt-1 flex max-h-96 flex-col overflow-y-auto rounded-md border
                       border-accent-bg bg-primary-bg p-1 shadow-overlay"
            >
                <!-- Before any suggestion, so nobody in a crisis scrolls past it. -->
                <div
                    v-if="result.crisis"
                    :data-testid="`${testIdPrefix}-care-crisis`"
                    class="m-1 flex flex-col gap-2 rounded-md border-2 border-error bg-error/10 px-3 py-2 text-sm
                           text-primary-text"
                >
                    <p class="m-0 font-semibold">
                        {{ t('search.careSearchCrisis') }}
                    </p>
                    <p class="m-0">
                        {{ t('search.careSearchCrisisTell') }}
                    </p>
                    <p class="m-0 flex flex-wrap gap-x-4 gap-y-1 font-semibold">
                        <!-- mousedown keeps focus in the box, so the panel stays open until the link opens. -->
                        <a
                            :href="TELL_LIFELINE.tel"
                            :data-testid="`${testIdPrefix}-care-crisis-call`"
                            class="text-primary underline underline-offset-2"
                            @mousedown.prevent
                        >{{ t('search.careSearchCrisisTellCall', { phone: TELL_LIFELINE.phone }) }}</a>
                        <a
                            :href="TELL_LIFELINE.url"
                            :data-testid="`${testIdPrefix}-care-crisis-chat`"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-primary underline underline-offset-2"
                            @mousedown.prevent
                        >
                            {{ t('search.careSearchCrisisTellChat') }}<span
                                class="sr-only"
                            >{{ ` ${t('common.opensInNewTab')}` }}</span>
                        </a>
                    </p>
                    <p class="m-0">
                        {{ t('search.careSearchCrisisInochi') }}
                    </p>
                    <p class="m-0 font-semibold">
                        <a
                            :href="INOCHI_NO_DENWA.tel"
                            :data-testid="`${testIdPrefix}-care-crisis-call-inochi`"
                            class="text-primary underline underline-offset-2"
                            @mousedown.prevent
                        >{{ t('search.careSearchCrisisTellCall', { phone: INOCHI_NO_DENWA.phone }) }}</a>
                    </p>
                </div>
                <!-- Before any suggestion, so nobody with a medical emergency scrolls past it. -->
                <p
                    v-if="result.emergency"
                    :data-testid="`${testIdPrefix}-care-emergency`"
                    class="m-1 rounded-md border-2 border-error bg-error/10 px-3 py-2 text-sm font-semibold text-primary-text"
                >
                    {{ t('search.careSearchEmergency') }}
                </p>
                <div
                    :id="listId"
                    :data-testid="`${testIdPrefix}-care-suggestions`"
                    role="listbox"
                    :aria-label="t('search.careSearchLabel')"
                    class="flex flex-col gap-1"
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
                            :data-testid="`${testIdPrefix}-care-option-${row.testKey}`"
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
            v-if="noMatch"
            :data-testid="`${testIdPrefix}-care-no-match`"
            class="field-hint"
        >
            {{ emptyMessage }}
            <button
                v-if="directoryError"
                type="button"
                :data-testid="`${testIdPrefix}-care-retry`"
                class="font-medium text-primary underline-offset-2 hover:underline"
                @click="emit('retry')"
            >
                {{ t('search.retry') }}
            </button>
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Facility, SpecialtyCategory } from '@findadoc/graphql'
import {
    CARE_SUGGESTION_KIND,
    careSearch,
    isCareSearchText,
    type CareSearchChoices,
    type CareSuggestion
} from '~/utils/careSearch'
import { useDebouncedText } from '~/composables/useDebouncedText'
import { CATEGORY_LABEL_KEYS } from '@findadoc/web-base/utils/specialtyLabelKeys'
import { hubPlaceName } from '@findadoc/web-base/utils/hubLabels'
import { INOCHI_NO_DENWA, TELL_LIFELINE } from '~/utils/crisisLines'

const props = defineProps<{
    choices: CareSearchChoices
    facilities: readonly Facility[]
    directoryLoading: boolean
    /** The directory failed to load: clinic names cannot be matched until a retry. */
    directoryError?: boolean
    /** `search` on /search, `home` on the homepage: the test ids start with it. */
    testIdPrefix: string
}>()

const emit = defineEmits<{ (e: 'pick', suggestion: CareSuggestion): void, (e: 'retry'): void }>()

const { t, locale } = useI18n()
const inputId = `search-care-text-${useId()}`
const listId = `${inputId}-list`
const hintId = `${inputId}-hint`

const text = ref('')
// The matcher scans every symptom, care option, and clinic, so it runs once typing pauses.
const { debounced: query, pending, flush } = useDebouncedText(text)
const activeIndex = ref(-1)
// The list hides while focus is elsewhere or after Escape, and comes back on the next keystroke.
const dismissed = ref(false)
const root = ref<HTMLElement | null>(null)

/** Focus that moves to a link in the panel (the crisis line) keeps it open; leaving the box and panel closes it. */
const input = ref<HTMLInputElement | null>(null)

/** Escape on a crisis link closes the panel, not the sheet, and returns focus to the box. */
function onLinkEscape(event: KeyboardEvent) {
    if (event.target === input.value || !panelOpen.value) return
    event.stopPropagation()
    // Focusing the box opens the panel, so it closes after.
    input.value?.focus()
    dismissed.value = true
}

function onFocusOut(event: FocusEvent) {
    const next = event.relatedTarget
    if (next instanceof Node && root.value?.contains(next)) return
    dismissed.value = true
}

function clinicLabel(facility: Facility): string {
    return locale.value === 'ja-JP' ? facility.nameJa || facility.nameEn : facility.nameEn || facility.nameJa
}

const searching = computed(() => isCareSearchText(query.value))
const result = computed(() => careSearch(query.value, props.choices, props.facilities, clinicLabel))
const listOpen = computed(() => !dismissed.value && result.value.suggestions.length > 0)
const notice = computed(() => result.value.emergency || result.value.crisis)
const panelOpen = computed(() => !dismissed.value && (listOpen.value || notice.value))

type Group = { key: string, heading: string, suggestions: CareSuggestion[] }

function groupOf(suggestion: CareSuggestion): { key: string, heading: string } {
    if (suggestion.kind === CARE_SUGGESTION_KIND.CLINIC) {
        return { key: 'clinics', heading: t('search.careSearchClinicsGroup') }
    }
    if (suggestion.kind !== CARE_SUGGESTION_KIND.AREA && suggestion.symptom) {
        return {
            key: `symptom-${suggestion.symptom.key}`,
            heading: t('search.careSearchForSymptom', { symptom: suggestion.symptom.label })
        }
    }
    return { key: 'care', heading: t('search.careSearchCareGroup') }
}

/* Under a heading each, in the order the headings first appear: a symptom's departments, care, clinics. */
const grouped = computed((): Group[] => {
    const groups: Group[] = []
    for (const suggestion of result.value.suggestions) {
        const { key, heading } = groupOf(suggestion)
        const group = groups.find(entry => entry.key === key)
        if (group) {
            group.suggestions.push(suggestion)
        } else {
            groups.push({ key, heading, suggestions: [suggestion] })
        }
    }
    return groups
})

/** The suggestions in the order shown, which the arrow keys follow. */
const suggestions = computed(() => grouped.value.flatMap(group => group.suggestions))
// "No match" waits for the pause: until then it would describe text that is no longer in the box.
const noMatch = computed(() => searching.value && !pending.value && !suggestions.value.length && !notice.value)

watch(text, () => {
    dismissed.value = false
})
// New suggestions (new text, or filters that changed underneath) start with no row highlighted.
watch(suggestions, () => {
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

/** The headings and rows. Row indexes run through every group, for the arrow keys. */
const groups = computed(() => {
    let index = 0
    return grouped.value.map(group => ({
        key: group.key,
        heading: group.heading,
        rows: group.suggestions.map(suggestion => ({
            index: index++,
            label: suggestion.label,
            detail: detail(suggestion),
            testKey: testKey(suggestion)
        }))
    }))
})

const emptyMessage = computed(() => {
    if (props.directoryError) return t('search.loadError')
    return props.directoryLoading ? t('search.careSearchLoading') : t('search.careSearchNoMatch')
})

const announcement = computed(() => {
    if (!searching.value) return ''
    const notices = [
        ...result.value.crisis
            ? [t('search.careSearchCrisis'), t('search.careSearchCrisisTell'), t('search.careSearchCrisisInochi')]
            : [],
        ...result.value.emergency ? [t('search.careSearchEmergency')] : []
    ]
    if (notices.length) return notices.join(' ')
    if (suggestions.value.length) return t('search.careSearchCount', suggestions.value.length)
    return noMatch.value ? emptyMessage.value : ''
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
    // A Japanese, Chinese, or Korean IME confirms a conversion with Enter: that is not a pick. Safari ends the
    // composition first and marks that Enter only with key code 229.
    if (event.isComposing || event.keyCode === 229) return
    // A key pressed before the pause acts on the text as typed, not on the last list shown.
    if (['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) flush()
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
            // With no list open, Enter reaches the form, which the homepage submits.
            if (!listOpen.value) break
            event.preventDefault()
            pick(activeIndex.value >= 0 && activeIndex.value < suggestions.value.length ? activeIndex.value : 0)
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
