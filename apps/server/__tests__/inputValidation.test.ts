import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { FIELD_LIMITS } from '@findadoc/utils'
import { ErrorCode } from '../src/result.js'
import { validateFacilitiesSearchInput, validateIdInput } from '../src/validation/validateFacility.js'
import { validateCreateSubmissionInputs, validateUpdateSubmissionInput } from '../src/validation/validateSubmissions.js'
import { generateRandomCreateSubmissionInput } from '../src/fakeData/fakeSubmissions.js'
import { getFacilityById } from '../src/services/facilityService.js'
import { getHealthcareProfessionalById } from '../src/services/healthcareProfessionalService.js'

const invalidId = { errorCode: ErrorCode.INVALID_ID, httpStatus: 400 }

describe('validateIdInput', () => {
    it.each(['x', '', 'x-y', '1', `${randomUUID()}x`])('refuses %j as an id', id => {
        expect(validateIdInput(id)).toMatchObject({ hasErrors: true, errors: [{ field: 'id', ...invalidId }] })
    })

    it('accepts a UUID', () => {
        expect(validateIdInput(randomUUID()).hasErrors).toBe(false)
    })
})

describe('reads by id', () => {
    it.each(['x', ''])('answers 400 INVALID_ID for facility id %j, not a server error', async id => {
        const result = await getFacilityById(id)

        expect(result.errors).toEqual([{ field: 'getFacilityById', ...invalidId }])
    })

    it.each(['x', ''])('answers 400 INVALID_ID for professional id %j, not a server error', async id => {
        const result = await getHealthcareProfessionalById(id)

        expect(result.errors).toEqual([{ field: 'getHealthcareProfessionalById', ...invalidId }])
    })

    it('answers 404 for a UUID with no row', async () => {
        const facility = await getFacilityById(randomUUID())
        const professional = await getHealthcareProfessionalById(randomUUID())

        expect(facility.errors?.[0]).toMatchObject({ errorCode: ErrorCode.NOT_FOUND, httpStatus: 404 })
        expect(professional.errors?.[0]).toMatchObject({ errorCode: ErrorCode.NOT_FOUND, httpStatus: 404 })
    })
})

describe('validateFacilitiesSearchInput page range', () => {
    it('refuses a negative offset or limit', () => {
        expect(validateFacilitiesSearchInput({ offset: -5 }).errors)
            .toEqual([{ field: 'offset', errorCode: ErrorCode.MIN_LIMIT, httpStatus: 400 }])
        expect(validateFacilitiesSearchInput({ limit: -1 }).errors)
            .toEqual([{ field: 'limit', errorCode: ErrorCode.MIN_LIMIT, httpStatus: 400 }])
    })

    it('refuses an offset past the cap', () => {
        expect(validateFacilitiesSearchInput({ offset: 100001 }).errors)
            .toEqual([{ field: 'offset', errorCode: ErrorCode.MAX_LIMIT, httpStatus: 400 }])
    })

    it('accepts zero and an unset page', () => {
        expect(validateFacilitiesSearchInput({ offset: 0, limit: 0 }).hasErrors).toBe(false)
        expect(validateFacilitiesSearchInput({ offset: null, limit: null }).hasErrors).toBe(false)
    })
})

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

    it('still lets a moderator write a longer note', () => {
        expect(validateUpdateSubmissionInput({ notes: 'a'.repeat(4096) }).hasErrors).toBe(false)
        expect(validateUpdateSubmissionInput({ notes: 'a'.repeat(4097) }).hasErrors).toBe(true)
    })
})
