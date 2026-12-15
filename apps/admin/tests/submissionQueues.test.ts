import { SubmissionQueue } from '@findadoc/graphql'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SUBMISSION_QUEUES, SUBMISSION_QUEUES } from '../utils/submissionQueues'

describe('submission queues', () => {
    it('start on New and User feedback, the work waiting for a moderator', () => {
        expect(DEFAULT_SUBMISSION_QUEUES).toEqual([SubmissionQueue.New, SubmissionQueue.UserFeedback])
    })

    it('list every queue once, defaults included', () => {
        expect(new Set(SUBMISSION_QUEUES).size).toBe(SUBMISSION_QUEUES.length)
        expect(DEFAULT_SUBMISSION_QUEUES.every(queue => SUBMISSION_QUEUES.includes(queue))).toBe(true)
    })
})
