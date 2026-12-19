<template>
    <div class="relative">
        <label
            :for="selectId"
            class="sr-only"
        >{{ t('bookApp.language') }}</label>
        <select
            :id="selectId"
            :value="selected"
            class="h-10 w-24 appearance-none truncate rounded-lg border border-border-strong bg-secondary-bg pr-8 pl-3
                text-sm
                font-medium text-primary-text transition-colors hover:border-primary sm:w-auto"
            data-testid="book-locale-picker"
            @keydown="onKeydown"
            @pointerdown="onPointerdown"
            @change="onChange"
            @blur="dropKeyboardChoice"
        >
            <option
                v-for="option in options"
                :key="option.code"
                :value="option.code"
                :lang="option.code"
                :data-testid="`book-locale-option-${option.code}`"
            >
                {{ option.name }}
            </option>
        </select>
        <svg
            class="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 stroke-primary-text-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <path d="m6 9 6 6 6-6" />
        </svg>
    </div>
</template>

<script setup lang="ts">
import type { Locale } from '#i18n'
import { mvpLocaleDisplayOptions } from '@findadoc/web-base/stores/localeStore'
import { isSelectBrowseKey } from '@findadoc/web-base/utils/selectKeyboard'

/**
 * The page language, each named in itself, as on the site. The path carries the locale, so
 * `setLocale` moves to the same page under the new prefix. A keyboard user browsing the closed list
 * confirms with Enter, so an arrow key never switches the page (WCAG 3.2.2).
 */
const { t, locale, locales, setLocale } = useI18n()
const selectId = useId()

const options = computed(() => locales.value.map(entry => ({
    code: entry.code,
    name: mvpLocaleDisplayOptions.find(option => option.code.replace('_', '-') === entry.code)?.simpleText
      ?? entry.code
})))

const selected = ref(String(locale.value))
watch(locale, value => {
    selected.value = String(value)
})

let browsingWithKeys = false
const keyboardChoicePending = ref(false)

function apply(code: string): void {
    if (code !== locale.value) {
        void setLocale(code as Locale)
    }
}

function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
        if (keyboardChoicePending.value) {
            event.preventDefault()
            keyboardChoicePending.value = false
            apply(selected.value)
        }
        return
    }
    if (isSelectBrowseKey(event)) {
        // The change from this key, if any, fires before the timer runs.
        browsingWithKeys = true
        setTimeout(() => {
            browsingWithKeys = false
        }, 0)
    }
}

function onChange(event: Event): void {
    if (!(event.target instanceof HTMLSelectElement)) {
        return
    }
    selected.value = event.target.value
    if (browsingWithKeys) {
        keyboardChoicePending.value = true
        return
    }
    keyboardChoicePending.value = false
    apply(selected.value)
}

/** Puts the current language back when a keyboard choice was never confirmed. */
function dropKeyboardChoice(): void {
    if (!keyboardChoicePending.value) {
        return
    }
    keyboardChoicePending.value = false
    selected.value = String(locale.value)
}

function onPointerdown(event: PointerEvent): void {
    if (!keyboardChoicePending.value) {
        return
    }
    dropKeyboardChoice()
    // Set the element too: the list opens before Vue would patch the bound value.
    if (event.currentTarget instanceof HTMLSelectElement) {
        event.currentTarget.value = selected.value
    }
}
</script>
