import { describe, expect, it } from 'vitest'
import { ErrorCode, type Result } from '../src/result.js'
import { buildFacilityUpdatePatch, contactForStorage } from '../src/services/facilityService.js'
import { blankFacilityNameErrors } from '../src/services/submissionService.js'
import { validateCreateFacilityInput, validateUpdateFacilityInput } from '../src/validation/validateFacility.js'

function nameErrors(result: Result<unknown>) {
    return (result.errors ?? [])
        .filter(error => error.field === 'nameEn' || error.field === 'nameJa')
        .map(error => [error.field, error.errorCode])
}

describe('facility name validation', () => {
    const onlineClinic = {
        online: true,
        contact: { phone: '', email: '', website: '' },
        healthcareProfessionalIds: []
    }

    it('requires both names on create once the spaces are trimmed', () => {
        expect(nameErrors(validateCreateFacilityInput({ ...onlineClinic, nameEn: '   ', nameJa: '\u3000' })))
            .toEqual([['nameEn', ErrorCode.REQUIRED], ['nameJa', ErrorCode.REQUIRED]])
        expect(nameErrors(validateCreateFacilityInput({ ...onlineClinic, nameEn: ' Fake Clinic ', nameJa: '偽医院' })))
            .toEqual([])
    })

    it('refuses an update that sends a blank name and allows one that leaves it out', () => {
        expect(nameErrors(validateUpdateFacilityInput({ nameEn: '  ' }))).toEqual([['nameEn', ErrorCode.REQUIRED]])
        expect(nameErrors(validateUpdateFacilityInput({ nameJa: '' }))).toEqual([['nameJa', ErrorCode.REQUIRED]])
        expect(nameErrors(validateUpdateFacilityInput({ nameJa: null }))).toEqual([['nameJa', ErrorCode.REQUIRED]])
        expect(nameErrors(validateUpdateFacilityInput({}))).toEqual([])
    })

    it('measures the length of the trimmed name', () => {
        const padded = ` ${'a'.repeat(128)} `
        expect(nameErrors(validateUpdateFacilityInput({ nameEn: padded }))).toEqual([])
        expect(nameErrors(validateUpdateFacilityInput({ nameEn: 'a'.repeat(129) })))
            .toEqual([['nameEn', ErrorCode.INVALID_LENGTH_TOO_LONG]])
    })

    it('refuses to approve a submission facility whose name is blank', () => {
        expect(blankFacilityNameErrors({ nameEn: ' ', nameJa: '偽医院' }).map(error => error.field)).toEqual(['nameEn'])
        expect(blankFacilityNameErrors({ nameEn: 'Fake Clinic', nameJa: '偽医院' })).toEqual([])
    })
})

describe('buildFacilityUpdatePatch names', () => {
    it('stores a clinic name without the spaces around it', () => {
        const patch = buildFacilityUpdatePatch({ nameEn: ' IS Dental ', nameJa: '　ISデンタル ' })
        expect(patch.name_en).toBe('IS Dental')
        expect(patch.name_ja).toBe('ISデンタル')
    })

    it('leaves a name the edit does not send alone', () => {
        const patch = buildFacilityUpdatePatch({ nameEn: 'Fake Clinic' })
        expect(patch.name_en).toBe('Fake Clinic')
        expect('name_ja' in patch).toBe(false)
    })
})

describe('contactForStorage', () => {
    it('stores address lines, email and website without the spaces around them', () => {
        const contact = contactForStorage({
            phone: '+81312345678',
            email: ' clinic@example.com ',
            website: ' https://clinic.example.com/ ',
            googleMapsUrl: '',
            address: {
                postalCode: ' 100-0001',
                prefectureEn: 'Tokyo',
                cityEn: 'Chiyoda ',
                addressLine1En: ' 1-1 Fake',
                addressLine2En: '2F, Fake Bldg. ',
                prefectureJa: '東京都',
                cityJa: '千代田区',
                addressLine1Ja: 'フェイク1-1 ',
                addressLine2Ja: ''
            }
        }, { clearLocation: false })

        expect(contact.email).toBe('clinic@example.com')
        expect(contact.website).toBe('https://clinic.example.com/')
        expect(contact.address).toMatchObject({
            postalCode: '100-0001',
            cityEn: 'Chiyoda',
            addressLine1En: '1-1 Fake',
            addressLine2En: '2F, Fake Bldg.',
            addressLine1Ja: 'フェイク1-1'
        })
    })

    it('keeps an online clinic without an address', () => {
        expect(contactForStorage({ phone: '', address: null }, { clearLocation: false }).address).toBe(null)
    })
})
