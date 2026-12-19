<template>
    <div class="flex min-h-dvh w-full flex-col bg-primary-bg font-sans text-primary-text">
        <a
            :href="`#${MAIN_CONTENT_ID}`"
            class="sr-only focus:not-sr-only"
        >{{ t('common.skipToContent') }}</a>
        <!--
            One slot in one place for both states: the page loads its clinic under the
            Find a Doc header, then the clinic header replaces it without remounting the page.
        -->
        <div
            class="flex flex-1 flex-col"
            :class="{ 'clinic-theme': themeStyle !== undefined }"
            :style="themeStyle"
            :data-testid="chrome === null ? undefined : 'clinic-branded'"
        >
            <BookHeader
                v-if="chrome === null"
                :locale-selector="route.meta.ownLocalePicker !== true"
            />
            <ClinicBrandedHeader
                v-else
                :chrome="chrome"
            />
            <main
                :id="MAIN_CONTENT_ID"
                tabindex="-1"
                class="flex-1 focus:outline-none"
            >
                <slot />
            </main>
        </div>
        <BookFooter />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useClinicBrandedChrome } from '~/composables/useClinicBranding'
import { clinicThemeVars } from '@findadoc/web-base/utils/clinicTheme'
import { MAIN_CONTENT_ID } from '~/utils/mainContent'

/**
 * Every page. A page sets the clinic's branding once its clinic loads (online consult v2 §4): its
 * logo or wordmark and its colour. Until then, and for a clinic with no clinic page, Find a Doc's
 * header. The footer sits outside the clinic colour, like the landing's.
 */
const { t } = useI18n()
const route = useRoute()
const state = useClinicBrandedChrome()
const chrome = computed(() => state.value?.chrome ?? null)
const themeStyle = computed(() => clinicThemeVars(chrome.value?.branding.primary))
</script>
