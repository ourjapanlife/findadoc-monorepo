import { describe, expect, it } from 'vitest'
import {
    CareService,
    Locale,
    Specialty,
    SpecialtyCategory,
    type Facility,
    type HealthcareProfessional
} from '@findadoc/graphql'
import { buildSearchQuery, filterDirectory, offeredCare, parseSearchQuery } from '@findadoc/web-base/utils/searchDirectory'
import { careAreaOptions, careServicesForArea } from '@findadoc/web-base/utils/specialtyPicker'
import { changedCareServices, toggleCareService } from '@findadoc/web-base/utils/careServices'

function facility(id: string, professionalIds: string[], careServices: CareService[] = []): Facility {
    return {
        id,
        nameEn: id,
        nameJa: id,
        healthcareProfessionalIds: professionalIds,
        supportedLanguages: [],
        careServices,
        contact: { address: { cityEn: 'Shibuya', cityJa: '渋谷', prefectureEn: 'Tokyo', prefectureJa: '東京都' } }
    } as unknown as Facility
}

function professional(id: string, specialties: Specialty[]): HealthcareProfessional {
    return {
        id,
        specialties,
        spokenLanguages: [Locale.EnUs],
        names: [],
        degrees: [],
        facilityIds: []
    } as unknown as HealthcareProfessional
}

const gynecologist = professional('gyn', [Specialty.ObstetricsAndGynecology])
const internist = professional('gp', [Specialty.InternalMedicine])
const professionals = [gynecologist, internist]

const gynClinic = facility('gyn-clinic', ['gyn'])
const sexualHealthClinic = facility('sexual-health-clinic', ['gp'], [CareService.StiTesting, CareService.Prep])
const pillClinic = facility('pill-clinic', [], [CareService.Contraception])
const unknownClinic = facility('unknown-clinic', ['gp'])
const facilities = [gynClinic, sexualHealthClinic, pillClinic, unknownClinic]

function ids(filters: Parameters<typeof filterDirectory>[2]) {
    return filterDirectory(facilities, professionals, filters).map(result => result.id)
}

describe('care area search', () => {
    it('matches a service-only area only through the clinic\'s services', () => {
        expect(ids({ specialtyGroup: SpecialtyCategory.SexualAndReproductiveHealth }))
            .toEqual(['sexual-health-clinic', 'pill-clinic'])
        expect(ids({ specialtyGroup: SpecialtyCategory.LgbtqCare })).toEqual(['sexual-health-clinic'])
    })

    it('matches women\'s health through a doctor\'s specialty or a clinic\'s service', () => {
        expect(ids({ specialtyGroup: SpecialtyCategory.WomensHealth })).toEqual(['gyn-clinic', 'pill-clinic'])
    })

    it('narrows to clinics that list a picked service, and keeps their doctors', () => {
        const results = filterDirectory(facilities, professionals, {
            specialtyGroup: SpecialtyCategory.SexualAndReproductiveHealth,
            careServices: [CareService.Prep]
        })
        expect(results.map(result => result.id)).toEqual(['sexual-health-clinic'])
        expect(results[0]?.healthcareProfessionals.map(hp => hp.id)).toEqual(['gp'])
    })

    it('never treats an empty service list as a match', () => {
        expect(ids({ careServices: [CareService.Abortion] })).toEqual([])
    })

    it('keeps a picked specialty working as before', () => {
        expect(ids({
            specialtyGroup: SpecialtyCategory.WomensHealth,
            specialties: [Specialty.ObstetricsAndGynecology]
        })).toEqual(['gyn-clinic'])
    })
})

describe('care service URL', () => {
    it('round-trips a service as a fixed word', () => {
        const query = buildSearchQuery({
            specialtyGroup: SpecialtyCategory.SexualAndReproductiveHealth,
            careServices: [CareService.StiTesting]
        })
        expect(query).toEqual({ group: 'sexual-and-reproductive-health', service: 'sti-testing' })
        expect(parseSearchQuery(query).careServices).toEqual([CareService.StiTesting])
    })

    it('drops an unknown service, and a service sent with a specialty', () => {
        expect(parseSearchQuery({ service: 'something-else' }).careServices).toBeUndefined()
        expect(parseSearchQuery({ specialty: 'pediatrics', service: 'prep' }).careServices).toBeUndefined()
    })

    it('puts a service-only link under an area that holds the service', () => {
        expect(parseSearchQuery({ service: 'gender-affirming-care' }).specialtyGroup)
            .toBe(SpecialtyCategory.LgbtqCare)
        expect(parseSearchQuery({ service: 'prep' }).specialtyGroup)
            .toBe(SpecialtyCategory.SexualAndReproductiveHealth)
        expect(parseSearchQuery({ group: 'lgbtq-care', service: 'prep' }).specialtyGroup)
            .toBe(SpecialtyCategory.LgbtqCare)
        expect(parseSearchQuery({ group: 'dental', service: 'abortion' }).specialtyGroup)
            .toBe(SpecialtyCategory.SexualAndReproductiveHealth)
    })
})

describe('offeredCare', () => {
    it('offers the specialties and services of everything the search matches', () => {
        const offered = offeredCare(facilities, professionals, {})
        expect(offered.specialties.sort()).toEqual([Specialty.InternalMedicine, Specialty.ObstetricsAndGynecology].sort())
        expect([...offered.services].sort())
            .toEqual([CareService.Contraception, CareService.Prep, CareService.StiTesting].sort())
    })

    it('drops a specialty no doctor matching the other filters has', () => {
        const japaneseOnly = offeredCare(facilities, professionals, { languages: [Locale.JaJp] })
        expect(japaneseOnly.specialties).toEqual([])
    })

    it('ignores the care filter already picked', () => {
        const picked = offeredCare(facilities, professionals, { specialties: [Specialty.InternalMedicine] })
        expect(picked.specialties).toContain(Specialty.ObstetricsAndGynecology)
    })
})

describe('care area picker', () => {
    const label = (code: string) => code

    it('offers a service-only area once a clinic lists one of its services', () => {
        expect(careAreaOptions(label, [], new Set(), undefined).map(option => option.code))
            .not.toContain(SpecialtyCategory.LgbtqCare)
        expect(careAreaOptions(label, [], new Set([CareService.GenderAffirmingCare]), undefined)
            .map(option => option.code)).toContain(SpecialtyCategory.LgbtqCare)
    })

    it('offers the services some clinic lists under the picked area', () => {
        expect(careServicesForArea(SpecialtyCategory.WomensHealth, new Set([CareService.Abortion, CareService.Prep]), undefined))
            .toEqual([CareService.Abortion])
        expect(careServicesForArea(undefined, new Set([CareService.Prep]), undefined)).toEqual([])
    })
})

describe('moderation care services', () => {
    it('toggles a service and keeps display order', () => {
        expect(toggleCareService([CareService.Abortion], CareService.StiTesting, true))
            .toEqual([CareService.StiTesting, CareService.Abortion])
        expect(toggleCareService([CareService.Abortion], CareService.Abortion, false)).toEqual([])
    })

    it('sends a change only when the set differs', () => {
        expect(changedCareServices([CareService.Pep, CareService.Prep], [CareService.Prep, CareService.Pep])).toBeNull()
        expect(changedCareServices([], [CareService.Prep])).toEqual([])
    })
})
