<template>
    <div
        v-if="label"
        class="flex flex-wrap items-center gap-x-3 gap-y-1.5"
    >
        <span
            class="chip h-auto min-h-7 max-w-full gap-1.5 px-2.5 py-1 text-xs whitespace-normal"
            :data-testid="testId"
        >
            <svg
                class="size-3.5 shrink-0 stroke-current"
                viewBox="0 0 24 24"
                fill="none"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Z" />
            </svg>
            {{ label }}
        </span>
        <NuxtLink
            v-if="guideLink && value === JapaneseInsurance.NotAccepted"
            :to="guidePath"
            class="w-fit text-sm text-primary underline"
            data-testid="japanese-insurance-guide-link"
        >
            {{ t('insuranceNote.guideLink') }}
        </NuxtLink>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { JapaneseInsurance } from '@findadoc/graphql'
import { INSURANCE_GUIDE_PATH } from '~/utils/japaneseInsurance'
import { localizedPath } from '~/utils/localePath'

/**
 * A clinic's Japanese public health insurance answer as one neutral pill (#18). Both answers
 * show; unknown shows nothing. Self-pay links the /insurance guide. The moderator's source note
 * stays internal and is never shown here. A card that is one big link (search results) hides
 * the guide link so the card stays a single tap target.
 */
const props = withDefaults(defineProps<{
    value: JapaneseInsurance | null | undefined
    guideLink?: boolean
}>(), { guideLink: true })

const { t, locale } = useI18n()
const guidePath = computed(() => localizedPath(INSURANCE_GUIDE_PATH, String(locale.value)))

const label = computed(() => {
    if (props.value === JapaneseInsurance.Accepted) {
        return t('insuranceNote.accepted')
    }
    if (props.value === JapaneseInsurance.NotAccepted) {
        return t('insuranceNote.selfPay')
    }
    return ''
})

const testId = computed(() => props.value === JapaneseInsurance.Accepted
    ? 'japanese-insurance-accepted'
    : 'japanese-insurance-not-accepted')
</script>
