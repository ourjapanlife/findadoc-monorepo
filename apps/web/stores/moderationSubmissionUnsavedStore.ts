import { defineStore } from 'pinia'
import { ref, type Ref } from 'vue'

type TryLeaveFn = (onLeave: () => void | Promise<void>) => void

/**
 * Router unsaved-changes guard reads this in addition to useUnsavedChanges' registry
 * so submission-edit dirty state is always visible during navigation.
 *
 * Form back/home actions call runLeaveOr (not router.push alone): the active edit form
 * registers tryLeave so confirmations run before leaving.
 */
export const useModerationSubmissionUnsavedStore = defineStore('moderationSubmissionUnsaved', () => {
    const isEditSubmissionFormDirty: Ref<boolean> = ref(false)
    const editFormTryLeave: Ref<TryLeaveFn | null> = ref(null)
    // True once the submission form has filled its fields. Until then Update and Approve would save empty fields.
    const isEditSubmissionFormReady: Ref<boolean> = ref(false)

    function setEditSubmissionFormDirty(value: boolean) {
        isEditSubmissionFormDirty.value = value
    }

    function setEditSubmissionFormReady(value: boolean) {
        isEditSubmissionFormReady.value = value
    }

    function registerEditFormTryLeave(fn: TryLeaveFn | null) {
        editFormTryLeave.value = fn
    }

    /** @deprecated Use registerEditFormTryLeave */
    function registerEditSubmissionTryClose(fn: (() => void) | null) {
        if (!fn) {
            registerEditFormTryLeave(null)
            return
        }
        registerEditFormTryLeave(onLeave => {
            fn()
            void onLeave()
        })
    }

    function runLeaveOr(onLeave: () => void | Promise<void>) {
        const fn = editFormTryLeave.value
        if (fn) {
            fn(onLeave)
            return
        }
        void onLeave()
    }

    function runEditSubmissionBackOr(fallback: () => void | Promise<void>) {
        runLeaveOr(fallback)
    }

    return {
        isEditSubmissionFormDirty,
        setEditSubmissionFormDirty,
        isEditSubmissionFormReady,
        setEditSubmissionFormReady,
        registerEditFormTryLeave,
        registerEditSubmissionTryClose,
        runLeaveOr,
        runEditSubmissionBackOr
    }
})
