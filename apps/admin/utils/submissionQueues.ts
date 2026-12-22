import { SubmissionQueue } from '@findadoc/graphql'

/**
 * The moderation queues, in the order the status chip lists them. The API decides what
 * each holds: New and For review are listings, User feedback is open corrections, and
 * Approved and Declined hold both kinds.
 */
export const SUBMISSION_QUEUES: readonly SubmissionQueue[] = [
    SubmissionQueue.New,
    SubmissionQueue.ForReview,
    SubmissionQueue.Approved,
    SubmissionQueue.Rejected,
    SubmissionQueue.UserFeedback
]

/**
 * The status chip starts on New and User feedback, and Reset goes back to them: both are work
 * waiting for a moderator. A moderator ticks more queues to add them.
 */
export const DEFAULT_SUBMISSION_QUEUES: readonly SubmissionQueue[] = [
    SubmissionQueue.New,
    SubmissionQueue.UserFeedback
]
