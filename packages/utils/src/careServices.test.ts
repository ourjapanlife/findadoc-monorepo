import { describe, expect, it } from 'vitest'
import { CareService, SpecialtyCategory } from '@findadoc/graphql'
import {
    CARE_SERVICE_AREAS,
    CARE_SERVICE_LABELS,
    CARE_SERVICES,
    careAreasWithChoices,
    careServicesInArea,
    careServicesProblem,
    normalizeCareServices
} from './careServices.js'
import { SPECIALTY_PICKER_GROUPS } from './specialties.js'

describe('care service vocabulary', () => {
    it('lists every CareService exactly once', () => {
        expect([...CARE_SERVICES].sort()).toEqual(Object.values(CareService).sort())
    })

    it('files every service under at least one care area, with both labels', () => {
        for (const service of CARE_SERVICES) {
            expect(CARE_SERVICE_AREAS[service].length).toBeGreaterThan(0)
            expect(CARE_SERVICE_LABELS[service].nameEn.trim()).not.toBe('')
            expect(CARE_SERVICE_LABELS[service].nameJa.trim()).not.toBe('')
        }
    })

    it('counts contraception and abortion toward women\'s health as well', () => {
        expect(careServicesInArea(SpecialtyCategory.WomensHealth)).toEqual([
            CareService.Contraception,
            CareService.EmergencyContraception,
            CareService.Abortion
        ])
    })

    it('counts prevention and gender-affirming care toward LGBTQ+ care', () => {
        expect(careServicesInArea(SpecialtyCategory.LgbtqCare)).toEqual([
            CareService.Prep,
            CareService.Pep,
            CareService.DoxyPep,
            CareService.GenderAffirmingCare
        ])
    })

    it('offers the service-only areas in search but not in the moderation specialty picker', () => {
        expect(careAreasWithChoices()).toContain(SpecialtyCategory.SexualAndReproductiveHealth)
        expect(careAreasWithChoices()).toContain(SpecialtyCategory.LgbtqCare)
        expect(SPECIALTY_PICKER_GROUPS).not.toContain(SpecialtyCategory.SexualAndReproductiveHealth)
        expect(SPECIALTY_PICKER_GROUPS).not.toContain(SpecialtyCategory.LgbtqCare)
    })
})

describe('careServicesProblem', () => {
    it('accepts an empty list and known services once each', () => {
        expect(careServicesProblem([])).toBeNull()
        expect(careServicesProblem([CareService.Prep, CareService.StiTesting])).toBeNull()
    })

    it('refuses an unknown or repeated service', () => {
        expect(careServicesProblem(['VASECTOMY'])).toBe('unknown_service')
        expect(careServicesProblem([CareService.Prep, CareService.Prep])).toBe('duplicate')
    })

    it('refuses a list longer than the vocabulary', () => {
        expect(careServicesProblem([...CARE_SERVICES, CareService.Prep])).toBe('too_many')
    })
})

describe('normalizeCareServices', () => {
    it('reads unknown or broken stored values as an empty list', () => {
        expect(normalizeCareServices(null)).toEqual([])
        expect(normalizeCareServices('not json')).toEqual([])
        expect(normalizeCareServices({})).toEqual([])
    })

    it('drops unknown values and repeats, in display order', () => {
        expect(normalizeCareServices([CareService.Abortion, 'OTHER', CareService.StiTesting, CareService.Abortion]))
            .toEqual([CareService.StiTesting, CareService.Abortion])
        expect(normalizeCareServices('["PREP"]')).toEqual([CareService.Prep])
    })
})
