<template>
    <div
        ref="anchorElement"
        class="mod-edit-only relative flex w-full"
    >
        <div
            class="mod-search-control flex h-12 w-full items-center gap-2 rounded-lg border border-border-strong px-3
                focus-within:border-primary"
        >
            <input
                :id="searchInputId"
                ref="searchInputElement"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                :aria-expanded="isListOpen"
                :aria-controls="listId"
                :aria-activedescendant="activeOptionId"
                :aria-invalid="invalid ? 'true' : undefined"
                :aria-describedby="describedBy"
                :placeholder="placeHolderText"
                :data-testid="`${dataTestId}`"
                :disabled="!isEditing"
                :tabindex="isEditing ? undefined : -1"
                class="min-w-0 grow bg-transparent text-primary-text placeholder-primary-text-muted
                    focus-visible:outline-none"
                @blur="handleSearchInputBlur"
                @keydown.esc="handleSearchInputEscape"
                @keydown.down="handleSearchInputArrowDown"
                @keydown.up="handleSearchInputArrowUp"
                @keydown.enter="handleSearchInputEnter"
                @input="handleSearchInputChange"
                @focus="handleSearchInputFocus"
            >
            <!-- The live region below says the count; this number is for sighted users. -->
            <span
                v-if="isListOpen && searchResultCount > 0"
                class="pl-2"
                aria-hidden="true"
            >
                {{ searchResultCount }}
            </span>
            <!-- Not a tab stop: Tab goes from the input to the next field, not to this icon. -->
            <button
                type="button"
                tabindex="-1"
                aria-hidden="true"
                :disabled="!isEditing"
                @click="searchInputElement?.focus()"
            >
                <SVGLookingGlass
                    role="img"
                    title="searching icon"
                    class="size-5 shrink-0 text-primary-text-muted"
                />
            </button>
        </div>
        <!-- Always in the page, so a screen reader hears the count change. -->
        <span
            role="status"
            aria-live="polite"
            class="sr-only"
            data-testid="mod-search-bar-status"
        >{{ liveMessage }}</span>
        <Teleport to="body">
            <ul
                v-if="isListOpen"
                :id="listId"
                ref="resultListElement"
                role="listbox"
                aria-multiselectable="true"
                :aria-label="placeHolderText"
                class="fixed z-40 flex flex-col divide-y divide-accent-bg overflow-x-hidden overflow-y-auto
                    rounded-lg border border-accent-bg bg-primary-bg shadow-raised"
                :style="menuStyle"
            >
                <!-- Options are worked from the combobox input (arrows, Enter) and never focused: no key handler. -->
                <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events -->
                <li
                    v-for="(item, index) in filteredItems"
                    :id="`${listId}-item-${index}`"
                    :key="item.id ?? index"
                    class="flex cursor-pointer justify-between"
                    :class="[
                        isSelected(item) ? 'bg-primary/10' : '',
                        selectedItemIndex === index ? 'bg-accent-bg' : '',
                    ]"
                    :data-result-index="index"
                    data-testid="mod-search-bar-search-result"
                    role="option"
                    :aria-selected="isSelected(item)"
                    @click="handleListItemClick"
                    @mousedown="handleListItemMouseDown"
                    @mousemove="() => { handleListItemMouseOver(index) }"
                >
                    <div class="flex min-w-0 items-center gap-3 px-3 py-2">
                        <div class="flex min-w-0 flex-col">
                            <span class="truncate font-medium text-primary-text">
                                {{ fieldsToDisplayCallback(item as ArrayType<T>).join(' · ') }}
                            </span>
                            <span
                                v-if="showResultId(item)"
                                class="truncate text-xs text-primary-text-muted"
                            >
                                {{ item.id }}
                            </span>
                        </div>
                    </div>
                    <div class="flex items-center">
                        <SVGCheckMark
                            class="m-3 h-4"
                            :class="[
                                isSelected(item) ? 'opacity-100' : 'opacity-10',
                            ]"
                        />
                    </div>
                </li>
                <!-- The directory search is still running: not a "no match" yet. -->
                <li
                    v-if="searching && !filteredItems.length"
                    role="presentation"
                    data-testid="mod-search-bar-searching"
                    class="m-3 flex cursor-default justify-center"
                >
                    <ChikoLoader size="sm" />
                </li>
                <!-- The directory search errored: an empty list here is not "no match". -->
                <li
                    v-else-if="searchFailed && !filteredItems.length"
                    role="presentation"
                    data-testid="mod-search-bar-search-failed"
                    class="m-3 cursor-default text-error"
                >
                    <span>{{ t('modSearchBar.searchFailed') }}</span>
                </li>
                <!-- Fallback for empty search results -->
                <li
                    v-else-if="!filteredItems.length"
                    role="presentation"
                    data-testid="mod-search-bar-search-no-match"
                    class="m-3 cursor-default"
                >
                    <span>{{ noMatchText }}</span>
                </li>
            </ul>
        </Teleport>
    </div>
</template>

<script setup lang="ts" generic="T extends Array<any>">
/*
    Vue Generics: https://vuejs.org/api/sfc-script-setup.html#generics
    Defining generic types using props
*/
import { computed, nextTick, onUnmounted, ref, useId, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ChikoLoader from '~/components/common/ChikoLoader.vue'
import SVGCheckMark from '~/assets/icons/check-mark.svg'
import SVGLookingGlass from '~/assets/icons/looking-glass.svg'
import { searchResultMenuBox } from '~/utils/searchResultMenu'
import type { SearchResultMenuBox } from '~/utils/searchResultMenu'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'

// Obtain the array inner type
type ArrayType<V> = V extends Array<infer U> ? U : never

const emit = defineEmits<{
    searchInputBlur: []
    searchInputArrowDown: []
    searchInputArrowUp: []
    searchInputEnter: []
    searchInputChange: [filteredItems: Ref<ArrayType<T>[]>, inputValue: string]
}>()

// Using a type from the user. T is defined when selectedItems is passed down.
const selectedItems = defineModel<T>({ required: true })

type Props = {
    placeHolderText: string
    noMatchText: string
    // Callback to display the desired output
    fieldsToDisplayCallback: (item: ArrayType<T>) => string[]
    defaultSuggestions: ArrayType<T>[]
    // True while an API search for the typed text is in flight
    searching?: boolean
    // True when the last API search failed, so the menu says so instead of "no match"
    searchFailed?: boolean
    // Id for the input, so a field label's `for` names it
    inputId?: string
    // Set by a required picker after a failed submit: the error state and the id of its message
    invalid?: boolean
    describedBy?: string

    //Optional test id for testing the component
    dataTestId?: string
}

const {
    placeHolderText,
    noMatchText,
    fieldsToDisplayCallback,
    defaultSuggestions,
    searching = false,
    searchFailed = false,
    inputId,
    invalid = false,
    describedBy
} = defineProps<Props>()

const showResultId = (item: { id?: unknown }) => {
    const id = item.id === null || item.id === undefined ? '' : String(item.id)
    if (!id) return false
    return !fieldsToDisplayCallback(item as ArrayType<T>).some(field => String(field) === id)
}

const { t } = useI18n()
const isEditing = useModerationFormEditing()
const listId = useId()
const anchorElement = ref<HTMLElement>()
const resultListElement = ref<HTMLElement>()
const menuBox = ref<SearchResultMenuBox | null>(null)
const searchInputElement = ref<HTMLInputElement>()
const searchInputValue = ref('')
const filteredItems = ref<ArrayType<T>[]>([])
const selectedItemIndex = ref(0)
const searchResultCount = ref(0)
// Escape closes the list and leaves focus in the input; typing or ArrowDown opens it again.
const isListOpen = ref(false)
const searchInputId = computed(() => inputId ?? `${listId}-input`)

/*
 * Options never take focus. Focus stays in the input, arrows move the highlight, and Enter toggles it,
 * so Tab always moves to the next field. aria-activedescendant tells assistive tech and browser agents
 * which option is highlighted.
 */
const activeOptionId = computed(() => (isListOpen.value && filteredItems.value.length
    ? `${listId}-item-${selectedItemIndex.value}`
    : undefined))

/** What the polite live region says: the result count, or that the search is running or failed. */
const liveMessage = computed(() => {
    if (!isListOpen.value) return ''
    if (searching && !filteredItems.value.length) return t('modSearchBar.searching')
    if (searchFailed && !filteredItems.value.length) return t('modSearchBar.searchFailed')
    return t('modSearchBar.resultCount', { count: searchResultCount.value }, searchResultCount.value)
})

const menuStyle = computed(() => {
    const box = menuBox.value
    if (!box) return undefined
    return {
        top: box.top === null ? 'auto' : `${box.top}px`,
        bottom: box.bottom === null ? 'auto' : `${box.bottom}px`,
        left: `${box.left}px`,
        width: `${box.width}px`,
        maxHeight: `${box.maxHeight}px`
    }
})

const placeMenu = () => {
    const anchor = anchorElement.value
    if (!import.meta.client || !anchor) return
    const rect = anchor.getBoundingClientRect()
    menuBox.value = searchResultMenuBox(rect, window.innerWidth, window.innerHeight)
}

const stopTrackingMenu = () => {
    if (!import.meta.client) return
    window.removeEventListener('resize', placeMenu)
    window.removeEventListener('scroll', onWindowScroll, true)
}

const onWindowScroll = (event: Event) => {
    const target = event.target
    if (target instanceof Node && resultListElement.value?.contains(target)) {
        return
    }
    placeMenu()
}

const trackMenu = () => {
    if (!isListOpen.value) return
    stopTrackingMenu()
    placeMenu()
    window.addEventListener('resize', placeMenu)
    window.addEventListener('scroll', onWindowScroll, true)
}

const handleListScroll = () => {
    const selectedElement = resultListElement.value?.querySelector(`[data-result-index="${selectedItemIndex.value}"]`)
    selectedElement?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest'
    })
}

const selectionId = (value: unknown): string | null => {
    if (typeof value !== 'object' || value === null || !('id' in value)) return null
    const id = value.id
    return typeof id === 'string' && id !== '' ? id : null
}

const sameSelection = (selected: unknown, item: unknown) => {
    if (selected === item) return true
    const selectedId = selectionId(selected)
    const itemId = selectionId(item)
    return selectedId !== null && selectedId === itemId
}

const isSelected = (item: unknown) => selectedItems.value.some(selected => sameSelection(selected, item))

const handleListItem = () => {
    if (!isEditing.value || !isListOpen.value || filteredItems.value.length === 0) return

    const item = filteredItems.value[selectedItemIndex.value]
    if (item === undefined) return
    const alreadySelected = selectedItems.value.some(selected => sameSelection(selected, item))

    // Assign a new array so a computed v-model setter runs; an in-place push never reaches it.
    selectedItems.value = (alreadySelected
        ? selectedItems.value.filter(selected => !sameSelection(selected, item))
        : [...selectedItems.value, item]) as T
}

const handleListItemClick = (event: MouseEvent) => {
    event.preventDefault()
    handleListItem()
}

const handleListItemMouseOver = (index: number) => {
    selectedItemIndex.value = index
}

const handleListItemMouseDown = (event: MouseEvent) => {
    // Prevent search input from being blurred
    event.preventDefault()
}

const handleSearchInputBlur = () => {
    isListOpen.value = false

    if (searchInputElement.value) {
        searchInputElement.value.value = ''
    }

    searchInputValue.value = ''
    filteredItems.value = defaultSuggestions
    emit('searchInputBlur')
}

/*
 * Escape closes an open list and stops there, so a dialog around the picker stays open. The typed
 * text stays, so ArrowDown or the next keystroke opens the same results again. With the list
 * already closed, Escape is left to the page.
 */
const handleSearchInputEscape = (event: KeyboardEvent) => {
    if (!isListOpen.value) return
    event.preventDefault()
    event.stopPropagation()
    isListOpen.value = false
    emit('searchInputBlur')
}

const openList = () => {
    if (!isEditing.value || isListOpen.value) return
    isListOpen.value = true
    runSearch(searchInputValue.value)
    nextTick(trackMenu)
}

const handleSearchInputArrowUp = (event: KeyboardEvent) => {
    event.preventDefault()
    if (!isListOpen.value) return
    if (selectedItemIndex.value > 0) {
        --selectedItemIndex.value
        handleListScroll()
    }
    emit('searchInputArrowUp')
}

const handleSearchInputArrowDown = (event: KeyboardEvent) => {
    event.preventDefault()
    if (!isListOpen.value) {
        openList()
        return
    }
    if (selectedItemIndex.value < filteredItems.value.length - 1) {
        ++selectedItemIndex.value
        handleListScroll()
    }
    emit('searchInputArrowDown')
}

const handleSearchInputEnter = (event: KeyboardEvent) => {
    event.preventDefault()
    // After Escape the list is closed: Enter must not toggle a row the moderator cannot see.
    if (!isListOpen.value) return
    handleListItem()
    emit('searchInputEnter')
}

function runSearch(value: string) {
    const inputValue = value.toLowerCase()

    selectedItemIndex.value = 0

    if (inputValue.trim() === '') {
        filteredItems.value = defaultSuggestions
        emit('searchInputChange', filteredItems as Ref<ArrayType<T>[]>, inputValue)
        return
    }

    /*
        We need to unwrap the `filteredItems` type since the original type is:
        Ref<UnwrapRefSimple<ArrayType<T>>[], ArrayType<T>[] | UnwrapRefSimple<ArrayType<T>>[]>
        We can't use UnwrapRefSimple as it is an internal Vue type. So, we need to explicitly
        define this variable as Ref<ArrayType<T>[]>.
    */
    emit('searchInputChange', filteredItems as Ref<ArrayType<T>[]>, inputValue)
}

const handleSearchInputChange = (event: Event) => {
    if (!(event.target instanceof HTMLInputElement)) return
    searchInputValue.value = event.target.value
    if (!isListOpen.value) {
        openList()
        return
    }
    runSearch(searchInputValue.value)
}

const handleSearchInputFocus = (event: Event) => {
    if (!isEditing.value) return
    if (event.target instanceof HTMLInputElement) {
        searchInputValue.value = event.target.value
    }
    openList()
}

watch(isListOpen, open => {
    if (open) return
    stopTrackingMenu()
    menuBox.value = null
})

onUnmounted(stopTrackingMenu)

watch(() => filteredItems.value, value => {
    searchResultCount.value = value.length
    // A late search reply can be shorter than the list the highlight was moved in: keep it on a real row
    if (selectedItemIndex.value >= value.length) {
        selectedItemIndex.value = 0
    }
})
</script>
