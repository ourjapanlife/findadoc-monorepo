import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { ErrorCode } from '../src/result.js'
import { validateFacilitiesSearchInput, validateIdInput } from '../src/validation/validateFacility.js'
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
