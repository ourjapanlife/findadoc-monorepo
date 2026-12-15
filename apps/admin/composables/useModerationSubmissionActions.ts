import { readonly } from 'vue'

export enum ModerationSubmissionActionType {
    Update = 'UPDATE',
    UpdateAndExit = 'UPDATE_AND_EXIT',
    Approve = 'APPROVE',
    ApproveAndNext = 'APPROVE_AND_NEXT',
    Reject = 'REJECT',
    RejectAndNext = 'REJECT_AND_NEXT'
}

type ModerationSubmissionAction = {
    id: number
    type: ModerationSubmissionActionType
}

export function useModerationSubmissionActions() {
    const lastAction = useState<ModerationSubmissionAction | null>(
        'moderation-submission-last-action',
        () => null
    )
    const actionSequence = useState<number>(
        'moderation-submission-action-sequence',
        () => 0
    )

    // The action whose request is in flight. The topbar disables its buttons and spins this one.
    const pendingAction = useState<ModerationSubmissionActionType | null>(
        'moderation-submission-pending-action',
        () => null
    )

    // A second action returns before it sets the action, so this reset is not a race.
    const releaseAction = () => {
        pendingAction.value = null
    }

    /** Runs the request for a topbar action. A second action while one runs is ignored. */
    const runModerationSubmissionAction = async (
        type: ModerationSubmissionActionType,
        action: () => Promise<unknown>
    ): Promise<void> => {
        if (pendingAction.value !== null) {
            return
        }
        pendingAction.value = type
        try {
            await action()
        } finally {
            releaseAction()
        }
    }

    const emitModerationSubmissionAction = (type: ModerationSubmissionActionType) => {
        if (pendingAction.value !== null) {
            return
        }
        actionSequence.value += 1
        lastAction.value = {
            id: actionSequence.value,
            type
        }
    }

    return {
        moderationSubmissionAction: readonly(lastAction),
        moderationSubmissionPendingAction: readonly(pendingAction),
        emitModerationSubmissionAction,
        runModerationSubmissionAction
    }
}
