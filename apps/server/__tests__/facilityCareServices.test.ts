import { describe, expect, it } from 'vitest'
import { CareService } from '@findadoc/graphql'
import { ErrorCode, type Result } from '../src/result.js'
import {
    validateCareServices,
    validateCreateFacilityInput,
    validateUpdateFacilityInput
} from '../src/validation/validateFacility.js'
import { validateUpdateSubmissionInput } from '../src/validation/validateSubmissions.js'
import { facilityFromRow } from '../src/services/mappersEntityService.js'
import { buildFacilityUpdatePatch } from '../src/services/facilityService.js'
import type { FacilitiesTable } from '../src/typeDefs/kyselyTypes.js'
import type { Selectable } from 'kysely'

function check(services: CareService[] | null | undefined) {
    const result: Result<unknown> = { data: undefined, hasErrors: false, errors: [] }
    validateCareServices(services, result)
    return result.errors?.map(error => [error.field, error.errorCode])
}

function serviceErrors(result: Result<unknown>) {
    return (result.errors ?? []).filter(error => error.field === 'careServices').map(error => error.errorCode)
}

describe('validateCareServices', () => {
    it('allows unknown', () => {
        expect(check(undefined)).toEqual([])
        expect(check(null)).toEqual([])
        expect(check([])).toEqual([])
    })

    it('allows services from the controlled list', () => {
        expect(check([CareService.StiTesting, CareService.Prep])).toEqual([])
    })

    it('refuses an unknown or repeated service', () => {
        expect(check(['VASECTOMY' as CareService])).toEqual([['careServices', ErrorCode.INVALID_INPUT]])
        expect(check([CareService.Prep, CareService.Prep])).toEqual([['careServices', ErrorCode.INVALID_INPUT]])
    })

    it('checks services on create and update', () => {
        const repeated = [CareService.Abortion, CareService.Abortion]
        expect(serviceErrors(validateCreateFacilityInput({
            nameEn: 'Fake Clinic',
            nameJa: 'フェイククリニック',
            online: true,
            contact: { phone: '', email: '', website: '' },
            healthcareProfessionalIds: [],
            careServices: repeated
        }))).toEqual([ErrorCode.INVALID_INPUT])
        expect(serviceErrors(validateUpdateFacilityInput({ careServices: repeated })))
            .toEqual([ErrorCode.INVALID_INPUT])
    })

    it('checks services on the facility a submission saves', () => {
        const facility = {
            nameEn: 'Fake Clinic',
            nameJa: 'フェイククリニック',
            contact: { phone: '', email: '', website: '' },
            healthcareProfessionalIds: []
        }
        const fieldErrors = (careServices: CareService[]) =>
            (validateUpdateSubmissionInput({ facility: { ...facility, careServices } }).errors ?? [])
                .filter(error => error.field === 'facility.careServices')
                .map(error => error.errorCode)

        expect(fieldErrors([CareService.Prep, CareService.Prep])).toEqual([ErrorCode.INVALID_INPUT])
        expect(fieldErrors([CareService.Prep])).toEqual([])
        expect(fieldErrors([])).toEqual([])
    })
})

describe('buildFacilityUpdatePatch', () => {
    it('stores the list in display order', () => {
        const patch = buildFacilityUpdatePatch({ careServices: [CareService.Abortion, CareService.StiTesting] })
        expect(JSON.parse(String(patch.care_services))).toEqual([CareService.StiTesting, CareService.Abortion])
    })

    it('clears the answer back to unknown with null or an empty list', () => {
        expect(buildFacilityUpdatePatch({ careServices: null }).care_services).toBe('[]')
        expect(buildFacilityUpdatePatch({ careServices: [] }).care_services).toBe('[]')
    })

    it('leaves services alone when the update does not send them', () => {
        expect(buildFacilityUpdatePatch({ nameEn: 'Fake Clinic' })).not.toHaveProperty('care_services')
    })
})

describe('facilityFromRow', () => {
    function row(careServices: unknown) {
        return {
            id: 'fake-facility',
            name_en: 'Fake Clinic',
            name_ja: 'フェイククリニック',
            contact: { phone: '', email: '', website: '' },
            care_services: careServices
        } as unknown as Selectable<FacilitiesTable>
    }

    it('reads a stored JSON string and drops values this build does not know', () => {
        expect(facilityFromRow(row('["PREP","OTHER"]')).careServices).toEqual([CareService.Prep])
        expect(facilityFromRow(row(undefined)).careServices).toEqual([])
    })
})
