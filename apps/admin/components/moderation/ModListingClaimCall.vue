<template>
    <section
        class="flex flex-col gap-3 rounded-lg border border-warning/50 bg-warning/10 p-4"
        aria-labelledby="mod-claim-call-heading"
        data-testid="mod-claim-call"
    >
        <h3
            id="mod-claim-call-heading"
            class="text-base font-semibold text-primary-text"
        >
            {{ t('verification.call.heading') }}
        </h3>
        <p class="m-0 text-sm text-primary-text">
            {{ t('verification.call.why') }}
        </p>

        <div
            v-if="code !== ''"
            class="flex flex-col gap-3"
            data-testid="mod-claim-call-code-panel"
        >
            <ol class="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-sm text-primary-text">
                <li>
                    {{ t('verification.call.stepCall') }}
                    <span
                        class="font-semibold whitespace-nowrap"
                        data-testid="mod-claim-call-phone"
                    >{{ phone || t('verification.call.noPhone') }}</span>
                </li>
                <li>{{ t('verification.call.stepAsk', { name: claimantName || t('verification.notGiven') }) }}</li>
                <li>{{ t('verification.call.stepRead') }}</li>
            </ol>
            <p
                class="m-0 w-fit rounded-lg border border-accent-bg bg-primary-bg px-5 py-3 font-mono text-4xl
                    font-bold tracking-widest text-primary-text tabular-nums"
                role="status"
                :aria-label="t('verification.call.codeLabel', { code: spokenCode })"
                data-testid="mod-claim-call-code"
            >
                {{ code }}
            </p>
            <p class="m-0 text-sm font-semibold text-primary-text">
                {{ t('verification.call.shownOnce') }}
            </p>
            <p class="m-0 text-sm text-primary-text-muted">
                {{ t('verification.call.afterCall') }}
            </p>
            <button
                type="button"
                class="btn btn-secondary btn-sm w-fit"
                data-testid="mod-claim-call-refresh"
                @click="emit('refresh')"
            >
                {{ t('verification.call.refresh') }}
            </button>
        </div>

        <template v-else>
            <p
                v-if="codeActive"
                class="m-0 text-sm text-primary-text-muted"
                data-testid="mod-claim-call-active"
            >
                {{ t('verification.call.earlierCode') }}
            </p>
            <p
                v-if="attemptsLeft === 0"
                class="m-0 text-sm text-primary-text-muted"
                data-testid="mod-claim-call-locked"
            >
                {{ t('verification.call.locked') }}
            </p>
            <button
                type="button"
                class="btn btn-primary btn-sm w-fit"
                :disabled="starting"
                :aria-busy="starting"
                data-testid="mod-claim-call-start"
                @click="start"
            >
                <ButtonSpinner v-if="starting" />
                {{ t('verification.call.start') }}
            </button>
        </template>
    </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { verificationErrorKey } from '~/utils/listingVerification'
import { startListingClaimCall } from '~/utils/listingVerificationApi'

/**
 * The contact check by phone. The moderator calls the number already on the listing, never one the
 * claimant gives, asks for the claimant, and reads out a 6-digit code. The API keeps only its hash, so
 * the code shows here once and cannot be shown again.
 */
const props = defineProps<{
    claimId: string
    phone: string
    claimantName: string
    /** A code from an earlier call is still waiting to be typed in. */
    codeActive: boolean
    attemptsLeft: number
}>()

const emit = defineEmits<{
    refresh: []
}>()

const { t } = useI18n()
const toast = useAppToast()
// Kept in memory on this screen only. Leaving the claim drops it.
const code = ref('')
const starting = ref(false)

// "1 2 3 4 5 6", so a screen reader reads each digit.
const spokenCode = computed(() => code.value.split('').join(' '))

async function start(): Promise<void> {
    if (starting.value) {
        return
    }
    starting.value = true
    const claimId = props.claimId
    try {
        const result = await startListingClaimCall(claimId)
        if (claimId !== props.claimId) {
            return
        }
        if (!result.ok) {
            toast.error(t(verificationErrorKey(result.code)))
            return
        }
        code.value = result.data
    } finally {
        starting.value = false
    }
}

watch(() => props.claimId, () => {
    code.value = ''
})
</script>
