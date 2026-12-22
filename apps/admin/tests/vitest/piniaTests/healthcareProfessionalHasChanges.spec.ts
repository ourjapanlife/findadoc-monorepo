import { describe, expect, it, vi } from 'vitest'
import { Degree, Gender, LicenseReviewStatus, Locale, type HealthcareProfessional } from '@findadoc/graphql'

vi.mock('@findadoc/web-base/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: vi.fn()
}))

const { healthcareProfessionalHasChanges } = await import('~/stores/healthcareProfessionalsStore')

const saved: HealthcareProfessional = {
    id: 'hp-1',
    additionalCredentials: [],
    additionalInfoForPatients: '',
    createdDate: '2026-01-01T00:00:00Z',
    updatedDate: '2026-01-02T00:00:00Z',
    degrees: [Degree.Md, Degree.Do],
    facilityIds: ['facility-1'],
    gender: Gender.Unknown,
    licenseReview: LicenseReviewStatus.NeedsReview,
    names: [
        { locale: Locale.EnUs, firstName: 'Hanako', lastName: 'Fake' },
        { locale: Locale.JaJp, firstName: '花子', lastName: 'フェイク' }
    ],
    specialties: [],
    spokenLanguages: [Locale.JaJp]
}

describe('healthcareProfessionalHasChanges', () => {
    it('sees no change on a clean load', () => {
        expect(healthcareProfessionalHasChanges(saved, { ...saved })).toBe(false)
    })

    it('counts picking the primary license as a change, so it can be saved', () => {
        expect(healthcareProfessionalHasChanges(saved, { ...saved, degrees: [Degree.Md] })).toBe(true)
    })

    it('counts a gender change', () => {
        expect(healthcareProfessionalHasChanges(saved, { ...saved, gender: Gender.Female })).toBe(true)
    })

    it('counts a linked facility change', () => {
        expect(healthcareProfessionalHasChanges(saved, { ...saved, facilityIds: [] })).toBe(true)
    })

    it('ignores a newer updated date, which is not an edit', () => {
        expect(healthcareProfessionalHasChanges(saved, { ...saved, updatedDate: '2026-02-01T00:00:00Z' })).toBe(false)
    })
})
