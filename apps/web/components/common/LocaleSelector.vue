<template>
    <div
        class="relative"
        data-testid="locale-selector"
    >
        <label
            :for="selectId"
            class="sr-only"
        >{{ t('hamburgerMenu.languageDropdownTitle') }}</label>
        <select
            :id="selectId"
            :value="selectedLocale"
            class="h-10 appearance-none rounded-lg border bg-secondary-bg pr-8 pl-3
                   text-sm font-medium transition-colors"
            :class="onPrimary
                ? 'border-transparent text-primary-text hover:bg-primary-bg'
                : 'border-border-strong text-primary-text hover:border-primary'"
            @keydown="onKeydown"
            @pointerdown="onPointerdown"
            @change="onChange"
            @blur="dropKeyboardChoice"
        >
            <option
                v-for="localeOption in localeOptions"
                :key="localeOption.code"
                :data-testid="`locale-option-${localeOption.code}`"
                :value="localeOption.code"
                :lang="toI18nCode(localeOption.code)"
            >
                {{ localeOption.simpleText }}
            </option>
        </select>
        <svg
            class="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2"
            :class="onPrimary ? 'stroke-primary-text' : 'stroke-primary-text-muted'"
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
// Nuxt vue-i18n documentation:
// https://i18n.nuxtjs.org/docs/v8/api/vue-i18n

import { computed, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { Locale } from '#i18n'
import type { Locale as GqlLocale } from '@findadoc/graphql'
import { useLocaleStore } from '@findadoc/web-base/stores/localeStore'
import { useUmami } from '~/composables/useUmamiTracking'
import { siteLanguage } from '~/utils/analyticsEvents'
import { isSelectBrowseKey } from '@findadoc/web-base/utils/selectKeyboard'
import { switchableLocaleCodes } from '~/utils/directoryLocales'

const props = defineProps<{
    onPrimary?: boolean
    /** vue-i18n codes to offer. A hosted clinic passes the locales it has copy for. Omit for every site locale. */
    localeCodes?: readonly string[]
}>()

const { t, locale, setLocale } = useI18n()
const localeStore = useLocaleStore()
const route = useRoute()
const { track } = useUmami()
const selectId = useId()

const localeOptions = computed(() => {
    const allowed = switchableLocaleCodes(
        props.localeCodes ?? localeStore.mvpLocaleDisplayOptions.map(option => toI18nCode(option.code)),
        route.path,
        String(locale.value)
    )
    return localeStore.mvpLocaleDisplayOptions.filter(option => allowed.includes(toI18nCode(option.code)))
})

function toGqlCode(code: string): string {
    return code.replace('-', '_')
}

function toI18nCode(code: string): string {
    return code.replace('_', '-')
}

const selectedLocale = ref(toGqlCode(locale.value))
localeStore.setLocale(selectedLocale.value as GqlLocale)

watch(locale, value => {
    const gqlCode = toGqlCode(String(value))
    if (selectedLocale.value !== gqlCode) {
        selectedLocale.value = gqlCode
    }
})

/**
 * The URL is the locale. setLocale navigates to the prefixed path and writes i18n_redirected,
 * so a later visit to `/` still lands on the chosen language.
 */
function applyLocale(newLocale: string) {
    const i18nCode = toI18nCode(newLocale)
    if (i18nCode === locale.value) {
        return
    }
    localeStore.setLocale(newLocale as GqlLocale)
    void setLocale(i18nCode as Locale)
    const to = siteLanguage(newLocale)
    if (to) track('Language switched', { to })
}

// On Windows and Linux an arrow key on a closed select changes its value at once. Switching the
// page language then would move a keyboard user who is only reading the options (WCAG 3.2.2), so a
// keyboard change waits for Enter, and leaving the select puts the current language back.
let browsingWithKeys = false
const keyboardChoicePending = ref(false)

function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Enter') {
        if (keyboardChoicePending.value) {
            event.preventDefault()
            keyboardChoicePending.value = false
            applyLocale(selectedLocale.value)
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

function onChange(event: Event) {
    if (!(event.target instanceof HTMLSelectElement)) {
        return
    }
    const value = event.target.value
    selectedLocale.value = value
    if (browsingWithKeys) {
        keyboardChoicePending.value = true
        return
    }
    keyboardChoicePending.value = false
    applyLocale(value)
}

/**
 * Puts the current language back when a keyboard choice was never confirmed: on leaving the select,
 * and before the pointer opens it, so picking the option the keys stopped on still fires a change.
 */
function dropKeyboardChoice() {
    if (!keyboardChoicePending.value) {
        return
    }
    keyboardChoicePending.value = false
    selectedLocale.value = toGqlCode(String(locale.value))
}

function onPointerdown(event: PointerEvent) {
    if (!keyboardChoicePending.value) {
        return
    }
    dropKeyboardChoice()
    // Set the element too: the list opens before Vue would patch the bound value.
    if (event.currentTarget instanceof HTMLSelectElement) {
        event.currentTarget.value = selectedLocale.value
    }
}
</script>
