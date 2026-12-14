import { describe, expect, it } from 'vitest'
import { FIELD_LIMITS } from '@findadoc/utils'
import { ErrorCode } from '../src/result.js'
import { validateCreateSubmissionInputs, validateUpdateSubmissionInput } from '../src/validation/validateSubmissions.js'
import { generateRandomCreateSubmissionInput } from '../src/fakeData/fakeSubmissions.js'

describe('new submission notes', () => {
    const withNotes = (notes: string) => ({ ...generateRandomCreateSubmissionInput(), notes })

    it('accepts a note up to the public form limit', () => {
        expect(validateCreateSubmissionInputs(withNotes('a'.repeat(FIELD_LIMITS.submissionNotes))).hasErrors).toBe(false)
    })

    it('refuses a note over the public form limit', () => {
        expect(validateCreateSubmissionInputs(withNotes('a'.repeat(FIELD_LIMITS.submissionNotes + 1))).errors)
            .toEqual([{ field: 'notes', errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG, httpStatus: 400 }])
    })

    it('refuses a note with a script tag', () => {
        expect(validateCreateSubmissionInputs(withNotes('<script>alert(1)</script>')).errors)
            .toEqual([{ field: 'notes', errorCode: ErrorCode.INVALID_INPUT, httpStatus: 400 }])
    })

    it('refuses a script tag that spans lines', () => {
        expect(validateCreateSubmissionInputs(withNotes('<script>\nalert(1)\n</script>')).errors)
            .toEqual([{ field: 'notes', errorCode: ErrorCode.INVALID_INPUT, httpStatus: 400 }])
    })

    it('refuses an oversized note of script tags at once, without scanning it', () => {
        const started = performance.now()
        const errors = validateCreateSubmissionInputs(withNotes('<script>'.repeat(4096))).errors

        expect(performance.now() - started).toBeLessThan(100)
        expect(errors).toEqual([{ field: 'notes', errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG, httpStatus: 400 }])
    })

    it('still lets a moderator write a longer note', () => {
        expect(validateUpdateSubmissionInput({ notes: 'a'.repeat(4096) }).hasErrors).toBe(false)
        expect(validateUpdateSubmissionInput({ notes: 'a'.repeat(4097) }).hasErrors).toBe(true)
    })
})
