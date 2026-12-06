import { describe, expect, it } from 'vitest'
import { Locale, type LocalizedNameInput } from '@findadoc/graphql'
import {
    approveOutcomeKind,
    displayPersonName,
    isApprovableName,
    nextSubmissionId,
    normalizedPhoneKey,
    possibleClinicDuplicates,
    possibleDoctorDuplicates,
    submissionApproveProblems
} from '~/utils/submissionApproveReview'

const completeFacility = {
    nameEn: 'Sakura Clinic',
    nameJa: 'さくらクリニック',
    phone: '03-1234-5678',
    email: '',
    website: '',
    online: true,
    mapLatitude: '',
    mapLongitude: ''
}

const romaji: LocalizedNameInput = { firstName: 'Hanako', lastName: 'Tanaka', locale: Locale.EnUs }
const japanese: LocalizedNameInput = { firstName: '花子', lastName: '田中', locale: Locale.JaJp }

const completeProfessional = {
    names: [romaji, japanese],
    degrees: ['MD'],
    specialties: ['INTERNAL_MEDICINE'],
    spokenLanguages: [Locale.EnUs]
}

describe('submissionApproveProblems', () => {
    it('finds nothing to fix on a complete new clinic and doctor', () => {
        expect(submissionApproveProblems({
            facility: completeFacility,
            facilityLinked: false,
            professional: completeProfessional,
            professionalsLinked: false
        })).toEqual([])
    })

    it('lists every missing field at once, clinic first', () => {
        const problems = submissionApproveProblems({
            facility: { ...completeFacility, nameEn: '', phone: '' },
            facilityLinked: false,
            professional: { ...completeProfessional, names: [romaji], specialties: [] },
            professionalsLinked: false
        })

        expect(problems.map(problem => problem.labelKey)).toEqual([
            'modFacilitySection.labelFacilityNameEn',
            'modFacilitySection.labelFacilityPhoneNumber',
            'modHealthcareProfessionalSection.japaneseName',
            'modSubmissionForm.approveProblemSpecialties'
        ])
        expect(problems[0]?.selector).toBe('[data-testid="mod-facility-section-nameEn"]')
    })

    it('lists a name the API would refuse for a digit, before the confirmation', () => {
        const problems = submissionApproveProblems({
            facility: completeFacility,
            facilityLinked: false,
            professional: { ...completeProfessional, names: [{ ...romaji, lastName: 'Reviewcheck054c4967' }, japanese] },
            professionalsLinked: false
        })

        expect(problems.map(problem => problem.labelKey)).toEqual(['modHealthcareProfessionalSection.romajiName'])
    })

    it('skips the fields of a linked clinic and linked doctors', () => {
        expect(submissionApproveProblems({
            facility: { ...completeFacility, nameEn: '', phone: '' },
            facilityLinked: true,
            professional: { names: [], degrees: [], specialties: [], spokenLanguages: [] },
            professionalsLinked: true
        })).toEqual([])
    })

    it('checks the address of a clinic that is not online', () => {
        const problems = submissionApproveProblems({
            facility: { ...completeFacility, online: false },
            facilityLinked: false,
            professional: completeProfessional,
            professionalsLinked: false
        })

        expect(problems.map(problem => problem.labelKey)).toContain('modFacilitySection.labelFacilityGoogleMapsUrl')
    })
})

describe('isApprovableName', () => {
    it('takes a complete name in its own script', () => {
        expect(isApprovableName(romaji)).toBe(true)
        expect(isApprovableName(japanese)).toBe(true)
        expect(isApprovableName({ ...romaji, middleName: 'Rose' })).toBe(true)
    })

    it('refuses digits and symbols, as the API does', () => {
        expect(isApprovableName({ ...romaji, lastName: 'Tanaka2' })).toBe(false)
        expect(isApprovableName({ ...romaji, middleName: 'R#' })).toBe(false)
    })

    it('refuses the other script in each locale', () => {
        expect(isApprovableName({ ...romaji, lastName: '田中' })).toBe(false)
        expect(isApprovableName({ ...japanese, firstName: 'Hanako' })).toBe(false)
    })
})

describe('approveOutcomeKind', () => {
    it('names what Approve writes for each mix of new and linked records', () => {
        expect(approveOutcomeKind(false, false)).toBe('createBoth')
        expect(approveOutcomeKind(true, false)).toBe('newDoctorExistingClinic')
        expect(approveOutcomeKind(false, true)).toBe('newClinicExistingDoctor')
        expect(approveOutcomeKind(true, true)).toBe('linkExisting')
    })
})

describe('displayPersonName', () => {
    it('prefers the romaji name, given name first', () => {
        expect(displayPersonName([japanese, romaji])).toBe('Hanako Tanaka')
    })

    it('falls back to the Japanese name, family name first', () => {
        expect(displayPersonName([japanese])).toBe('田中 花子')
    })
})

describe('possibleClinicDuplicates', () => {
    const listed = [
        { id: 'a', nameEn: 'Sakura  Clinic.', nameJa: '別の名前', contact: { phone: '+81 3-9999-0000' } },
        { id: 'b', nameEn: 'Other', nameJa: '他', contact: { phone: '+81312345678' } },
        { id: 'c', nameEn: 'Unrelated', nameJa: '無関係', contact: { phone: '0120-000-000' } }
    ]

    it('matches a listed clinic by name, ignoring case, spaces, and punctuation', () => {
        expect(possibleClinicDuplicates(completeFacility, listed)).toEqual([
            { facility: { id: 'a', nameEn: 'Sakura  Clinic.', nameJa: '別の名前' }, reasons: ['name'] },
            { facility: { id: 'b', nameEn: 'Other', nameJa: '他' }, reasons: ['phone'] }
        ])
    })

    it('reads +81 as the leading 0 of a Japanese number', () => {
        expect(normalizedPhoneKey('+81 3-1234-5678')).toBe('0312345678')
        expect(normalizedPhoneKey('03-1234-5678')).toBe('0312345678')
    })

    it('ignores an empty name and a short phone', () => {
        expect(possibleClinicDuplicates({ nameEn: '', nameJa: '', phone: '123' }, listed)).toEqual([])
    })
})

describe('possibleDoctorDuplicates', () => {
    const listed = [
        { id: 'same', names: [{ firstName: 'hanako', lastName: 'TANAKA', locale: Locale.EnUs }] },
        { id: 'other-locale', names: [{ firstName: 'Hanako', lastName: 'Tanaka', locale: Locale.JaJp }] },
        { id: 'different', names: [{ firstName: 'Taro', lastName: 'Tanaka', locale: Locale.EnUs }] }
    ]

    it('matches the same family and given name in the same locale', () => {
        expect(possibleDoctorDuplicates([romaji], listed).map(professional => professional.id)).toEqual(['same'])
    })

    it('does not match on an incomplete name', () => {
        expect(possibleDoctorDuplicates([{ ...romaji, firstName: '' }], listed)).toEqual([])
    })
})

describe('nextSubmissionId', () => {
    it('opens the row after the decided one', () => {
        expect(nextSubmissionId(['a', 'b', 'c'], 'b', ['a', 'c'])).toBe('c')
    })

    it('skips a row someone else decided meanwhile', () => {
        expect(nextSubmissionId(['a', 'b', 'c', 'd'], 'b', ['a', 'd'])).toBe('d')
    })

    it('goes back to the top of the queue after the last row', () => {
        expect(nextSubmissionId(['a', 'b'], 'b', ['a'])).toBe('a')
    })

    it('returns null when the queue is empty', () => {
        expect(nextSubmissionId(['a'], 'a', [])).toBeNull()
        expect(nextSubmissionId(['a'], 'a', ['a'])).toBeNull()
    })
})
