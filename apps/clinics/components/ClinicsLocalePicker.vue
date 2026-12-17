<template>
    <label class="flex items-center gap-2 text-sm">
        <span class="sr-only">{{ t('clinicsApp.language') }}</span>
        <select
            :value="locale"
            class="h-10 rounded-lg border border-accent-bg bg-primary-bg px-2 text-primary-text"
            data-testid="clinics-locale-picker"
            @change="choose"
        >
            <option
                v-for="option in options"
                :key="option.code"
                :value="option.code"
            >
                {{ option.name }}
            </option>
        </select>
    </label>
</template>

<script setup lang="ts">
import type { Locale } from '#i18n'

/** The dashboard's language. Nuxt i18n keeps the choice in a cookie; paths carry no locale. */
const { t, locale, locales, setLocale } = useI18n()

const options = computed(() => locales.value.map(entry => ({ code: entry.code, name: entry.name ?? entry.code })))

async function choose(event: Event): Promise<void> {
    await setLocale((event.target as HTMLSelectElement).value as Locale)
}
</script>
