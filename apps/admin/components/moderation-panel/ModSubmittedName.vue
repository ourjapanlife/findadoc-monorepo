<template>
    <div
        class="mb-4 flex flex-col gap-1 rounded-lg border border-accent-bg bg-primary-bg p-3 text-sm"
        data-testid="mod-submitted-name"
    >
        <p class="m-0 text-primary-text">
            <span class="font-semibold">{{ t('modSubmissionForm.submittedName') }}</span>
            <span
                class="ml-2 select-all"
                data-testid="mod-submitted-name-raw"
            >{{ raw }}</span>
        </p>
        <p
            class="m-0 text-primary-text-muted"
            data-testid="mod-submitted-name-parsed"
        >
            <template v-if="parsedLabel">
                {{ parsed?.locale === Locale.JaJp
                    ? t('modSubmissionForm.submittedNameReadAsJapanese', { name: parsedLabel })
                    : t('modSubmissionForm.submittedNameReadAsRomaji', { name: parsedLabel }) }}
            </template>
            <template v-else>
                {{ t('modSubmissionForm.submittedNameNotSplit') }}
            </template>
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Locale } from '@findadoc/graphql'
import { splitPersonName } from '@findadoc/utils'
import { useI18n } from '#imports'

/**
 * The name exactly as the submitter typed it, next to how the form read it. The moderator checks
 * the split instead of retyping the name.
 */
const props = defineProps<{
    raw: string
}>()

const { t } = useI18n()
const parsed = computed(() => splitPersonName(props.raw))
const parsedLabel = computed(() => {
    const split = parsed.value
    if (split === null) {
        return ''
    }
    const family = t('modSubmissionForm.submittedNameFamily', { name: split.lastName })
    const given = t('modSubmissionForm.submittedNameGiven', { name: split.firstName })
    const middle = split.middleName ? t('modSubmissionForm.submittedNameMiddle', { name: split.middleName }) : ''
    return [family, given, middle].filter(Boolean).join(' · ')
})
</script>
