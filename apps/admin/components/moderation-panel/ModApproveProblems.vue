<template>
    <div
        role="alert"
        class="mb-4 flex flex-col gap-2 rounded-xl border border-error bg-error/10 p-4 text-primary-text"
        data-testid="mod-approve-problems"
    >
        <p class="m-0 font-bold">
            {{ t('modSubmissionForm.approveProblemsHeading') }}
        </p>
        <ul class="m-0 flex list-disc flex-col gap-1 pl-5">
            <li
                v-for="problem in problems"
                :key="problem.selector"
            >
                <button
                    type="button"
                    class="text-left text-primary underline underline-offset-4 hover:text-primary-hover"
                    data-testid="mod-approve-problem"
                    @click="emit('focusProblem', problem)"
                >
                    {{ t(problem.labelKey) }}
                </button>
            </li>
        </ul>
    </div>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import type { ApproveProblem } from '~/utils/submissionApproveReview'

/** Everything Approve would refuse. Each item takes the moderator to its field. */
defineProps<{
    problems: readonly ApproveProblem[]
}>()

const emit = defineEmits<{
    focusProblem: [problem: ApproveProblem]
}>()

const { t } = useI18n()
</script>
