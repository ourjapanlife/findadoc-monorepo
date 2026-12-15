<template>
    <div
        class="mb-4 flex flex-wrap items-center gap-3"
        data-testid="mod-submission-header"
    >
        <ModStatusPill
            v-for="pill in pills"
            :key="pill"
            :pill="pill"
        />
        <span
            class="text-sm text-primary-text-muted"
            data-testid="mod-submission-header-date"
        >
            {{ t('modSubmissionForm.submittedOn', { date: formatToReadableDate(submission.createdDate) }) }}
        </span>
        <ModCopyId
            :id="submission.id"
            :label="t('modCopyId.submissionId')"
        />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Submission } from '@findadoc/graphql'
import { useI18n } from '#imports'
import { formatToReadableDate } from '@findadoc/web-base/utils/dateUtils'
import { moderationPills } from '~/utils/moderationSubmissionStatus'

/** Status, submitted date, and a copyable id above a submission under review. */
const props = defineProps<{
    submission: Submission
}>()

const { t } = useI18n()
const pills = computed(() => moderationPills(props.submission))
</script>
