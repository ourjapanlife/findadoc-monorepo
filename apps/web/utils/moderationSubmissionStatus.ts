import { SubmissionKind, type Submission } from '@findadoc/graphql'
import { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'
import { formErrorKey, translatedFormError, type Translate } from '@findadoc/web-base/utils/formErrorMessage'

/**
 * Where a submission sits in moderation (#22). The database keeps `pending`, `under_review`,
 * `approved`, and `rejected`. Moderators read the last one as Declined.
 */
export const MODERATION_STATUS = {
    New: 'NEW',
    UnderReview: 'UNDER_REVIEW',
    Approved: 'APPROVED',
    Declined: 'DECLINED'
} as const

export type ModerationStatus = typeof MODERATION_STATUS[keyof typeof MODERATION_STATUS]

/** The pill a list row or the review screen shows. Feedback marks a visitor correction. */
export type ModerationPill = ModerationStatus | 'FEEDBACK'

type StatusFlags = Pick<Submission, 'isApproved' | 'isRejected' | 'isUnderReview'>

export function moderationStatus(submission: StatusFlags): ModerationStatus {
    if (submission.isApproved) {
        return MODERATION_STATUS.Approved
    }
    if (submission.isRejected) {
        return MODERATION_STATUS.Declined
    }
    if (submission.isUnderReview) {
        return MODERATION_STATUS.UnderReview
    }
    return MODERATION_STATUS.New
}

/**
 * The status part of a moderator's Update. Saving a New submission starts its review. Any other
 * status is left alone, so saving an approved or declined one does not send it back to review.
 */
export function statusFlagsForUpdate(submission: StatusFlags | undefined): { isUnderReview?: true } {
    return submission !== undefined && moderationStatus(submission) === MODERATION_STATUS.New
        ? { isUnderReview: true }
        : {}
}

export const MODERATION_PILL_LABEL_KEYS: Readonly<Record<ModerationPill, string>> = {
    NEW: 'modListContainerItem.newSubmission',
    UNDER_REVIEW: 'modListContainerItem.underReviewSubmission',
    APPROVED: 'modListContainerItem.approvedSubmission',
    DECLINED: 'modListContainerItem.rejectedSubmission',
    FEEDBACK: 'modListContainerItem.feedbackSubmission'
}

export function isCorrection(submission: Pick<Submission, 'kind'>): boolean {
    return submission.kind === SubmissionKind.Correction
}

/** The status pill first, then the Feedback tag on a correction. Color is never the only signal. */
export function moderationPills(submission: Pick<Submission, 'kind'> & StatusFlags): ModerationPill[] {
    const status = moderationStatus(submission)
    return isCorrection(submission) ? [status, 'FEEDBACK'] : [status]
}

/**
 * Open reports on the same clinic besides this one. `openOnClinic` counts open corrections only,
 * so this row is taken off only when it is open itself: a decided correction in Approved or
 * Declined is not one of them.
 */
export function otherOpenReportsOnClinic(
    submission: Pick<Submission, 'kind'> & StatusFlags,
    openOnClinic: number
): number {
    if (!isCorrection(submission)) {
        return 0
    }
    const isOpen = !submission.isApproved && !submission.isRejected
    return Math.max(0, openOnClinic - (isOpen ? 1 : 0))
}

/** True when every error says the submission is already approved. */
export function onlyAlreadyApproved(result: { errors?: { code?: string | null }[] | null } | undefined): boolean {
    const errorCodes = result?.errors?.map(error => error.code) ?? []
    return errorCodes.length > 0 && errorCodes.every(code => code === ErrorCode.SUBMISSION_ALREADY_APPROVED)
}

/**
 * A draft save that lost the race with another moderator's approval (#138). The submission is
 * read-only now, so the moderator is told so and taken back to the list instead of seeing an error.
 * Returns true when it handled the result.
 */
export async function leaveIfAlreadyApproved(
    result: { errors?: { code?: string | null }[] | null } | undefined,
    actions: { t: Translate, showInfo: (message: string) => void, leave: () => Promise<void> }
): Promise<boolean> {
    if (!onlyAlreadyApproved(result)) {
        return false
    }
    actions.showInfo(translatedFormError(actions.t, formErrorKey.submissionAlreadyApproved))
    await actions.leave()
    return true
}
