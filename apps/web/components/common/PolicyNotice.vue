<template>
    <section
        v-if="isOpen"
        class="border-b border-primary/15 bg-primary/8 px-4 py-1.5 print:hidden"
        :aria-label="t('policyNotice.label')"
        data-testid="policy-notice"
    >
        <!-- A thin strip above the nav: centred text, and the close button pinned to the right. -->
        <div class="relative flex items-center justify-center">
            <p class="px-10 text-center text-sm text-primary-text">
                <!-- Phones get one short line, so the strip does not push the page down. -->
                <span class="hidden sm:inline">{{ t('policyNotice.message') }}</span>
                <span class="sm:hidden">{{ t('policyNotice.short') }}</span>
                <NuxtLink
                    :to="privacyPath"
                    class="ml-1 font-semibold whitespace-nowrap text-primary underline"
                    data-testid="policy-notice-link"
                >{{ t('policyNotice.link') }}</NuxtLink>
            </p>
            <button
                type="button"
                class="btn btn-ghost btn-sm absolute top-1/2 right-0 -translate-y-1/2 px-2 text-primary-text"
                :aria-label="t('policyNotice.dismiss')"
                :title="t('policyNotice.dismiss')"
                data-testid="policy-notice-dismiss"
                @click="dismiss"
            >
                <!-- The same cross as the site's dialogs, so it reads as a close button. -->
                <svg
                    class="size-5 stroke-current"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke-width="2"
                    stroke-linecap="round"
                    aria-hidden="true"
                >
                    <path d="M6 6l12 12M18 6 6 18" />
                </svg>
            </button>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { localizedPath } from '@findadoc/web-base/utils/localePath'
import { POLICY_NOTICE, POLICY_NOTICE_STORAGE_KEY, shouldShowPolicyNotice } from '~/utils/policyNotice'

const { t, locale } = useI18n()
const isOpen = ref(false)
const privacyPath = computed(() => `${localizedPath('/privacypolicy', String(locale.value))}#latest-change`)

function readDismissed(): string | null {
    try {
        return window.localStorage.getItem(POLICY_NOTICE_STORAGE_KEY)
    } catch {
        // Storage can be blocked; then the notice just shows each visit until it expires.
        return null
    }
}

onMounted(() => {
    isOpen.value = shouldShowPolicyNotice(new Date(), readDismissed())
})

function dismiss() {
    isOpen.value = false
    try {
        window.localStorage.setItem(POLICY_NOTICE_STORAGE_KEY, POLICY_NOTICE.id)
    } catch {
        // Nothing to do: it is hidden for this page view either way.
    }
}
</script>
