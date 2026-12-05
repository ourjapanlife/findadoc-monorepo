import { describe, expect, it } from 'vitest'
import { statusFlagsForUpdate } from '~/utils/moderationSubmissionStatus'

const NEW = { isApproved: false, isRejected: false, isUnderReview: false }

describe('statusFlagsForUpdate', () => {
    it('starts the review when a New submission is saved', () => {
        expect(statusFlagsForUpdate(NEW)).toEqual({ isUnderReview: true })
    })

    it('leaves an approved submission approved', () => {
        expect(statusFlagsForUpdate({ ...NEW, isApproved: true })).toEqual({})
    })

    it('leaves a declined submission declined', () => {
        expect(statusFlagsForUpdate({ ...NEW, isRejected: true })).toEqual({})
    })

    it('sends no status for a submission already under review, or one not loaded', () => {
        expect(statusFlagsForUpdate({ ...NEW, isUnderReview: true })).toEqual({})
        expect(statusFlagsForUpdate(undefined)).toEqual({})
    })
})
