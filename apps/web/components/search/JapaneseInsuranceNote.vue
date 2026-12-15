<template>
    <LabeledChipGroup
        v-if="label"
        :label="t('search.insuranceLabel')"
    >
        <template #icon>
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
        </template>
        <template #default="{ labelId }">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span
                    class="chip h-auto min-h-7 max-w-full px-2.5 py-1 text-xs whitespace-normal"
                    :aria-describedby="labelId"
                    :data-testid="testId"
                >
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
    </LabeledChipGroup>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { JapaneseInsurance } from '@findadoc/graphql'
import LabeledChipGroup from '~/components/search/LabeledChipGroup.vue'
import { INSURANCE_GUIDE_PATH } from '@findadoc/web-base/utils/japaneseInsurance'
import { localizedPath } from '@findadoc/web-base/utils/localePath'

/**
 * A clinic's Japanese public health insurance answer: one neutral pill under a "Japanese health
 * insurance" heading. Both answers show; unknown shows nothing. Self-pay links the /insurance guide.
 * The moderator's source note stays internal. A search card is one big link, so it hides the guide link.
 */
const props = withDefaults(defineProps<{
    value: JapaneseInsurance | null | undefined
    guideLink?: boolean
}>(), { guideLink: true })

const { t, locale } = useI18n()
const guidePath = computed(() => localizedPath(INSURANCE_GUIDE_PATH, String(locale.value)))

const label = computed(() => {
    if (props.value === JapaneseInsurance.Accepted) {
        return t('search.insuranceAccepted')
    }
    if (props.value === JapaneseInsurance.NotAccepted) {
        return t('search.insuranceSelfPay')
    }
    return ''
})

const testId = computed(() => props.value === JapaneseInsurance.Accepted
    ? 'japanese-insurance-accepted'
    : 'japanese-insurance-not-accepted')
</script>
