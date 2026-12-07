<template>
    <div
        role="status"
        class="mb-4 flex flex-col gap-2 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm text-primary-text"
        :data-testid="`mod-possible-duplicates-${kind}`"
    >
        <p class="m-0 font-semibold">
            {{ heading }}
        </p>
        <ul class="m-0 flex list-none flex-col gap-2 p-0">
            <li
                v-for="item in items"
                :key="item.id"
                class="flex flex-wrap items-center gap-2"
            >
                <NuxtLink
                    :to="editPath(item.id)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-primary underline underline-offset-4"
                    data-testid="mod-possible-duplicate-link"
                >
                    {{ item.label }}
                    <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span>
                </NuxtLink>
                <span class="text-primary-text-muted">
                    {{ reasonText(item.reasons) }}
                </span>
                <button
                    type="button"
                    class="btn btn-secondary btn-sm w-fit"
                    data-testid="mod-possible-duplicate-use"
                    @click="emit('use', item.id)"
                >
                    {{ useLabel }}
                </button>
            </li>
        </ul>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from '#imports'
import { moderationFacilityPath, moderationHealthcareProfessionalPath } from '~/utils/moderationUtils'
import type { ClinicDuplicateReason } from '~/utils/submissionApproveReview'

/**
 * Listed clinics or doctors that look like the submitted one. The moderator links the listed one
 * instead of approving a second copy, or approves anyway.
 */
const props = defineProps<{
    kind: 'clinic' | 'doctor'
    items: readonly { id: string, label: string, reasons: readonly ClinicDuplicateReason[] }[]
}>()

const emit = defineEmits<{
    use: [id: string]
}>()

const { t } = useI18n()
const router = useRouter()

const isClinic = computed(() => props.kind === 'clinic')
const heading = computed(() => isClinic.value
    ? t('modSubmissionForm.possibleDuplicateClinics')
    : t('modSubmissionForm.possibleDuplicateDoctors'))
const useLabel = computed(() => isClinic.value
    ? t('modSubmissionForm.useExistingFacility')
    : t('modSubmissionForm.useExistingDoctor'))
const editPath = (id: string) => isClinic.value
    ? moderationFacilityPath(router, id)
    : moderationHealthcareProfessionalPath(router, id)

const REASON_KEYS: Readonly<Record<ClinicDuplicateReason, string>> = {
    name: 'modSubmissionForm.duplicateReasonName',
    phone: 'modSubmissionForm.duplicateReasonPhone'
}

const reasonText = (reasons: readonly ClinicDuplicateReason[]) =>
    reasons.map(reason => t(REASON_KEYS[reason])).join(' · ')
</script>
