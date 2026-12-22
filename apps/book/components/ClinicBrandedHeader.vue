<template>
    <header
        data-testid="clinic-branded-header"
        class="sticky top-0 z-30 w-full border-b border-accent-bg bg-primary-bg/90 backdrop-blur-md"
    >
        <div class="px-6 landscape:px-12">
            <div class="page-container flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
                <img
                    v-if="logoSrc !== null"
                    :src="logoSrc"
                    :alt="chrome.branding.displayName"
                    class="h-10 w-auto max-w-56 object-contain"
                    data-testid="clinic-branded-logo"
                >
                <p
                    v-else
                    class="min-w-0 text-lg/tight font-semibold text-primary"
                    data-testid="clinic-branded-wordmark"
                >
                    {{ wordmark }}
                </p>
                <div class="flex flex-wrap items-center gap-2">
                    <BookLocalePicker v-if="chrome.localeSelector" />
                </div>
            </div>
        </div>
    </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ClinicBrandedChrome } from '~/composables/useClinicBranding'
import { clinicWordmark } from '@findadoc/web-base/utils/booking/clinicBranding'
import { clinicLogoUrl } from '~/utils/siteLinks'

/** The clinic's logo, or its wordmark in the page language (ja on Japanese pages, en on every other). */
const props = defineProps<{
    chrome: ClinicBrandedChrome
}>()

const { locale } = useI18n()

const logoSrc = computed(() => clinicLogoUrl(props.chrome.branding))
const wordmark = computed(() => clinicWordmark(props.chrome.branding, String(locale.value)))
</script>
