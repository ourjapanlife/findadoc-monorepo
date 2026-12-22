<template>
    <div class="flex flex-col gap-3">
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <h1
                class="displayed-section-header text-xl font-semibold text-primary-text md:text-2xl lg:shrink-0"
            >
                {{ listHeading(moderationSubmissionsStore.selectedModerationListViewChosen) }}
            </h1>
            <div
                class="flex w-full max-w-full min-w-0 flex-col gap-2
                landscape:flex-row landscape:flex-wrap landscape:justify-end"
            >
                <NuxtLink
                    v-if="showAddHpButton"
                    :to="NEW_HEALTHCARE_PROFESSIONAL_PATH"
                    data-testid="add-hp-button"
                    class="inline-flex min-h-11 w-full max-w-full min-w-0 items-center justify-center
                    rounded-lg border border-accent-bg bg-secondary-bg px-3 py-2 text-center text-sm/tight
                    font-semibold wrap-break-word whitespace-normal
                    text-primary-text hover:bg-accent-bg/20 landscape:w-auto"
                >
                    {{ t('modListTopbar.addHealthcareProfessional') }}
                </NuxtLink>
                <NuxtLink
                    v-if="showAddFacilityButton"
                    :to="NEW_FACILITY_PATH"
                    data-testid="add-facility-button"
                    class="inline-flex min-h-11 w-full max-w-full min-w-0 items-center justify-center
                    rounded-lg border border-accent-bg bg-secondary-bg px-3 py-2 text-center text-sm/tight
                    font-semibold wrap-break-word whitespace-normal
                    text-primary-text hover:bg-accent-bg/20 landscape:w-auto"
                >
                    {{ t('modListTopbar.addFacility') }}
                </NuxtLink>
            </div>
        </div>
        <ModVerificationTabs v-if="showVerificationTabs" />
        <div
            v-if="showReviewFilter || showArchiveFilter"
            class="flex w-full min-w-0 flex-wrap items-center gap-2"
        >
            <FilterChip
                v-if="showReviewFilter"
                :model-value="reviewSelection"
                :items="reviewItems"
                :label="t('modListTopbar.reviewFilter')"
                test-id="mod-review-filter"
                @update:model-value="setReviewSelection"
            />
            <FilterChip
                v-if="showArchiveFilter"
                :model-value="archiveSelection"
                :items="archiveItems"
                :label="t('modListTopbar.archiveFilter')"
                :default-value="defaultArchiveSelection"
                test-id="mod-archive-filter"
                @update:model-value="setArchiveSelection"
            />
        </div>
        <div
            v-if="moderationSubmissionsStore.selectedModerationListViewChosen === SelectedModerationListView.Submissions"
            class="flex w-full min-w-0 flex-wrap items-center gap-2"
        >
            <FilterChip
                :model-value="moderationSubmissionsStore.selectedSubmissionQueues"
                :items="queueItems"
                :label="t('modListTopbar.statusFilter')"
                :default-value="defaultQueues"
                test-id="mod-submission-status-filter"
                multiselect
                @update:model-value="moderationSubmissionsStore.setSelectedSubmissionQueues"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { NEW_FACILITY_PATH, NEW_HEALTHCARE_PROFESSIONAL_PATH } from '~/utils/moderationRoutes'
import { computed } from 'vue'
import { ArchiveFilter, SubmissionQueue } from '@findadoc/graphql'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import FilterChip from '~/components/common/FilterChip.vue'
import ModVerificationTabs from '~/components/moderation/ModVerificationTabs.vue'
import { SelectedModerationListView, useModerationSubmissionsStore } from '~/stores/moderationSubmissionsStore'
import { DEFAULT_SUBMISSION_QUEUES, SUBMISSION_QUEUES } from '~/utils/submissionQueues'
import { useCurrentUserAccessStore } from '~/stores/currentUserAccessStore'
import {
    PROFESSIONAL_REVIEW_QUEUE,
    useHealthcareProfessionalsStore,
    type ProfessionalReviewQueue
} from '~/stores/healthcareProfessionalsStore'
import { useI18n } from '#imports'

const { t } = useI18n()
const moderationSubmissionsStore = useModerationSubmissionsStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()
const facilitiesStore = useFacilitiesStore()
const accessStore = useCurrentUserAccessStore()

const showAddHpButton = computed(() =>
    moderationSubmissionsStore.selectedModerationListViewChosen
    === SelectedModerationListView.HealthcareProfessionals
    && accessStore.hasScope('write:healthcareprofessionals'))

const showAddFacilityButton = computed(() =>
    moderationSubmissionsStore.selectedModerationListViewChosen
    === SelectedModerationListView.Facilities
    && accessStore.hasScope('write:facilities'))

const VERIFICATION_VIEWS: readonly SelectedModerationListView[] = [
    SelectedModerationListView.ListingClaims,
    SelectedModerationListView.ChangeRequests,
    SelectedModerationListView.LicenseChecks
]

const showVerificationTabs = computed(() =>
    VERIFICATION_VIEWS.includes(moderationSubmissionsStore.selectedModerationListViewChosen))

const showReviewFilter = computed(() =>
    moderationSubmissionsStore.selectedModerationListViewChosen
    === SelectedModerationListView.HealthcareProfessionals)

/** One review queue at a time: a single-choice chip, empty for every professional. */
const reviewItems = computed(() => [
    { value: PROFESSIONAL_REVIEW_QUEUE.License, label: t('modListTopbar.licenseReview') },
    { value: PROFESSIONAL_REVIEW_QUEUE.Name, label: t('modListTopbar.nameReview') }
])

const reviewSelection = computed<ProfessionalReviewQueue[]>(() => {
    const queue = healthcareProfessionalsStore.reviewQueue
    return queue === null ? [] : [queue]
})

function setReviewSelection(selection: ProfessionalReviewQueue[]) {
    healthcareProfessionalsStore.setReviewQueue(selection[0] ?? null)
}

const showArchiveFilter = computed(() =>
    moderationSubmissionsStore.selectedModerationListViewChosen === SelectedModerationListView.Facilities
    || moderationSubmissionsStore.selectedModerationListViewChosen === SelectedModerationListView.HealthcareProfessionals)

/** Archived records are kept but hidden from the public. The list starts on the active ones. */
const defaultArchiveSelection = [ArchiveFilter.Active]

const archiveItems = computed(() => [
    { value: ArchiveFilter.Active, label: t('modListTopbar.archiveFilterActive') },
    { value: ArchiveFilter.Archived, label: t('modListTopbar.archiveFilterArchived') },
    { value: ArchiveFilter.All, label: t('modListTopbar.archiveFilterAll') }
])

const archiveSelection = computed<ArchiveFilter[]>(() => {
    const current = moderationSubmissionsStore.selectedModerationListViewChosen === SelectedModerationListView.Facilities
        ? facilitiesStore.archiveFilter
        : healthcareProfessionalsStore.archiveFilter
    return [current]
})

function setArchiveSelection(selection: ArchiveFilter[]) {
    const next = selection[0] ?? ArchiveFilter.Active
    if (moderationSubmissionsStore.selectedModerationListViewChosen === SelectedModerationListView.Facilities) {
        facilitiesStore.setArchiveFilter(next)
        return
    }
    healthcareProfessionalsStore.setArchiveFilter(next)
}

// Literal t() calls, so i18n/cleanUnusedLocaleKeys.js sees each key as used.
const QUEUE_LABEL_KEYS: Record<SubmissionQueue, () => string> = {
    [SubmissionQueue.New]: () => t('modSections.new'),
    [SubmissionQueue.ForReview]: () => t('modSections.forReview'),
    [SubmissionQueue.Approved]: () => t('modSections.approved'),
    [SubmissionQueue.Rejected]: () => t('modSections.rejected'),
    [SubmissionQueue.UserFeedback]: () => t('modSections.userFeedback')
}

const defaultQueues = [...DEFAULT_SUBMISSION_QUEUES]

/** Five queues. New is ticked by default, and a moderator ticks more to add them. */
const queueItems = computed(() => SUBMISSION_QUEUES.map(queue => ({
    value: queue,
    label: QUEUE_LABEL_KEYS[queue](),
    count: moderationSubmissionsStore.statusTotalCounts[queue]
})))

const listHeading = (selectedView: SelectedModerationListView) => {
    switch (selectedView) {
        case SelectedModerationListView.Submissions:
            return t('modSections.submissions')
        case SelectedModerationListView.Facilities:
            return t('modListTopbar.facilities')
        case SelectedModerationListView.HealthcareProfessionals:
            return t('modListTopbar.healthcareProfessionals')
        case SelectedModerationListView.ClinicAccounts:
            return t('modSections.clinicAccounts')
        case SelectedModerationListView.ListingClaims:
        case SelectedModerationListView.ChangeRequests:
        case SelectedModerationListView.LicenseChecks:
            return t('admin.nav.verification')
        default:
            return ''
    }
}
</script>
