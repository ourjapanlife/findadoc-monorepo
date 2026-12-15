<template>
    <div
        class="flex w-full min-w-0 flex-col gap-2 p-2 font-bold
        landscape:flex-row landscape:items-center landscape:justify-between"
    >
        <button
            type="button"
            data-testid="mod-edit-submission-back-to-dashboard"
            :class="[buttonBaseClass, backButtonClass, buttonOutlineClass, buttonPaddingClass]"
            @click="goToDashboard"
        >
            {{ t('modEditFacilityOrHPTopbar.back') }}
        </button>
        <div
            v-if="!isApprovedSelected"
            class="grid w-full min-w-0 grid-cols-2 gap-2
            landscape:flex landscape:w-auto landscape:max-w-full landscape:flex-1 landscape:flex-wrap landscape:justify-end"
        >
            <template v-if="!isCorrectionSelected">
                <button
                    type="button"
                    :class="[buttonBaseClass, actionButtonClass, buttonOutlineClass, buttonPaddingClass]"
                    data-testid="submission-topNav-update"
                    :disabled="actionsDisabled"
                    :aria-busy="isActionPending(ModerationSubmissionActionType.Update)"
                    @click="requestUpdate"
                >
                    <ButtonSpinner v-if="isActionPending(ModerationSubmissionActionType.Update)" />
                    {{ t('modEditSubmissionTopNav.update') }}
                </button>
                <button
                    type="button"
                    :class="[buttonBaseClass, actionButtonClass, buttonOutlineClass, buttonPaddingClass]"
                    data-testid="submission-topNav-updateAndExit"
                    :disabled="actionsDisabled"
                    :aria-busy="isActionPending(ModerationSubmissionActionType.UpdateAndExit)"
                    @click="requestUpdateAndExit"
                >
                    <ButtonSpinner v-if="isActionPending(ModerationSubmissionActionType.UpdateAndExit)" />
                    {{ t('modEditSubmissionTopNav.updateAndExit') }}
                </button>
            </template>
            <button
                v-if="!isCorrectionSelected"
                data-testid="mod-edit-submission-reject-next-button"
                :disabled="actionsDisabled"
                :aria-busy="isActionPending(ModerationSubmissionActionType.RejectAndNext)"
                type="button"
                :class="[buttonBaseClass, actionButtonClass, buttonDangerClass, buttonPaddingClass]"
                @click="emitModerationSubmissionAction(ModerationSubmissionActionType.RejectAndNext)"
            >
                <ButtonSpinner v-if="isActionPending(ModerationSubmissionActionType.RejectAndNext)" />
                {{ t('modEditSubmissionTopNav.rejectAndNext') }}
            </button>
            <button
                data-testid="mod-edit-submission-reject-button"
                :disabled="actionsDisabled"
                :aria-busy="isActionPending(ModerationSubmissionActionType.Reject)"
                type="button"
                :class="[buttonBaseClass, actionButtonClass, buttonDangerClass, buttonPaddingClass]"
                @click="requestRejectConfirmation"
            >
                <ButtonSpinner v-if="isActionPending(ModerationSubmissionActionType.Reject)" />
                {{ t('modEditSubmissionTopNav.reject') }}
            </button>
            <button
                type="button"
                data-testid="mod-edit-submission-approve-button"
                :disabled="actionsDisabled"
                :aria-busy="isActionPending(ModerationSubmissionActionType.Approve)"
                :class="[buttonBaseClass, actionButtonClass, buttonPrimaryClass, buttonPaddingClass]"
                @click="requestApproveConfirmation"
            >
                <ButtonSpinner v-if="isActionPending(ModerationSubmissionActionType.Approve)" />
                {{ t('modEditSubmissionTopNav.approve') }}
            </button>
            <button
                v-if="!isCorrectionSelected"
                type="button"
                data-testid="mod-edit-submission-approve-next-button"
                :disabled="actionsDisabled"
                :aria-busy="isActionPending(ModerationSubmissionActionType.ApproveAndNext)"
                :class="[buttonBaseClass, actionButtonClass, buttonPrimaryClass, buttonPaddingClass]"
                @click="emitModerationSubmissionAction(ModerationSubmissionActionType.ApproveAndNext)"
            >
                <ButtonSpinner v-if="isActionPending(ModerationSubmissionActionType.ApproveAndNext)" />
                {{ t('modEditSubmissionTopNav.approveAndNext') }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useModalStore } from '@findadoc/web-base/stores/modalStore'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { ModerationSubmissionActionType, useModerationSubmissionActions } from '~/composables/useModerationSubmissionActions'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { leaveToModerationDashboard } from '~/utils/moderationUtils'
import { isCorrection } from '~/utils/moderationSubmissionStatus'
import { useModerationSubmissionsStore } from '~/stores/moderationSubmissionsStore'

const { t } = useI18n()
const router = useRouter()
const moderationScreenStore = useModerationScreenStore()
const modalStore = useModalStore()

const moderationSubmissionUnsavedStore = useModerationSubmissionUnsavedStore()
const { emitModerationSubmissionAction, moderationSubmissionPendingAction } = useModerationSubmissionActions()
const actionPending = computed(() => moderationSubmissionPendingAction.value !== null)
const isActionPending = (type: ModerationSubmissionActionType) => moderationSubmissionPendingAction.value === type
const moderationSubmissionsStore = useModerationSubmissionsStore()

// A correction has nothing to save: the moderator approves or declines what the visitor sent.
const isCorrectionSelected = computed(() => {
    const selected = moderationSubmissionsStore.selectedSubmissionData
    return selected !== undefined && selected.id === moderationSubmissionsStore.selectedSubmissionId && isCorrection(selected)
})

// An approved submission is read-only: it has nothing to save, approve, or decline.
const isApprovedSelected = computed(() => {
    const selected = moderationSubmissionsStore.selectedSubmissionData
    return selected !== undefined && selected.id === moderationSubmissionsStore.selectedSubmissionId && selected.isApproved
})

// Nothing is saved, approved, or declined until the submission has loaded and, for a listing, the form is filled.
const selectedLoaded = computed(() => {
    const selected = moderationSubmissionsStore.selectedSubmissionData
    return selected !== undefined && selected.id === moderationSubmissionsStore.selectedSubmissionId
})
const actionsDisabled = computed(() => actionPending.value
  || !selectedLoaded.value
  || (!isCorrectionSelected.value && !moderationSubmissionUnsavedStore.isEditSubmissionFormReady))

const goToDashboard = () => {
    moderationSubmissionUnsavedStore.runLeaveOr(() =>
        leaveToModerationDashboard(router, moderationScreenStore, modalStore, 'submissions'))
}

const buttonBaseClass = 'inline-flex min-h-11 min-w-0 max-w-full items-center justify-center gap-2 rounded-full border-2'
  + ' break-words text-center text-sm font-bold leading-tight landscape:text-base'
  + ' disabled:cursor-not-allowed disabled:opacity-50'
const actionButtonClass = 'w-full landscape:w-auto landscape:shrink-0'
const backButtonClass = 'w-auto shrink-0 self-start landscape:self-center'
const buttonPaddingClass = 'px-3 py-2 whitespace-normal landscape:px-5'
const buttonOutlineClass = 'bg-secondary-bg border-primary-text-muted text-primary-text hover:bg-accent-bg/20'
const buttonPrimaryClass = 'bg-primary border-primary text-primary-text-inverted hover:bg-primary-hover'
const buttonDangerClass = 'bg-secondary-bg border-error text-error hover:bg-error/10'

const requestUpdateAndExit = () => {
    emitModerationSubmissionAction(ModerationSubmissionActionType.UpdateAndExit)
}

const requestUpdate = () => {
    emitModerationSubmissionAction(ModerationSubmissionActionType.Update)
}

const requestApproveConfirmation = () => {
    emitModerationSubmissionAction(ModerationSubmissionActionType.Approve)
}

const requestRejectConfirmation = () => {
    emitModerationSubmissionAction(ModerationSubmissionActionType.Reject)
}
</script>
