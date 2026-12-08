import { describe, expect, it } from 'vitest'
import { leaveIfAlreadyApproved, statusFlagsForUpdate } from '~/utils/moderationSubmissionStatus'
import { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'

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

describe('leaveIfAlreadyApproved', () => {
    const t = (key: string) => (key === 'serverErrorMessages.submissionAlreadyApproved'
        ? 'This submission is already approved.'
        : undefined)

    function actionsSpy() {
        const shown: string[] = []
        let left = 0
        return {
            shown,
            leftCount: () => left,
            actions: { t, showInfo: (message: string) => shown.push(message), leave: async () => { left += 1 } }
        }
    }

    it('tells the moderator and returns to the dashboard when a save finds the submission approved', async () => {
        const spy = actionsSpy()
        const result = { errors: [{ code: ErrorCode.SUBMISSION_ALREADY_APPROVED }] }

        expect(await leaveIfAlreadyApproved(result, spy.actions)).toBe(true)
        expect(spy.shown).toEqual(['This submission is already approved.'])
        expect(spy.leftCount()).toBe(1)
    })

    it('leaves any other error to the form', async () => {
        const spy = actionsSpy()
        const result = {
            errors: [{ code: ErrorCode.SUBMISSION_ALREADY_APPROVED }, { code: ErrorCode.INVALID_SUBMISSION_APPROVAL }]
        }

        expect(await leaveIfAlreadyApproved(result, spy.actions)).toBe(false)
        expect(await leaveIfAlreadyApproved({ errors: [] }, spy.actions)).toBe(false)
        expect(await leaveIfAlreadyApproved(undefined, spy.actions)).toBe(false)
        expect(spy.shown).toEqual([])
        expect(spy.leftCount()).toBe(0)
    })
})
