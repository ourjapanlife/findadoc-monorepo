<template>
    <section
        v-if="isOpen"
        class="border-b border-accent-bg bg-secondary-bg px-4 py-2 print:hidden"
        :aria-label="t('policyNotice.label')"
        data-testid="policy-notice"
    >
        <div class="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2 text-sm">
            <p class="text-primary-text">
                {{ t('policyNotice.message') }}
                <NuxtLink
                    :to="privacyPath"
                    class="text-primary underline"
                    data-testid="policy-notice-link"
                >{{ t('policyNotice.link') }}</NuxtLink>
            </p>
            <button
                type="button"
                class="btn btn-secondary shrink-0"
                data-testid="policy-notice-dismiss"
                @click="dismiss"
            >
                {{ t('policyNotice.dismiss') }}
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
