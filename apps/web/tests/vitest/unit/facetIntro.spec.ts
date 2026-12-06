import { expect } from 'chai'
import { Gender, JapaneseInsurance, Locale, OpeningDay, PaymentType, Specialty } from '@findadoc/graphql'
import type { FacetPage } from '@/utils/facetIndex'
import { facetIntroStats, FACET_INTRO_CITY_LIMIT } from '@/utils/facetIntro'

type Facility = FacetPage['facilities'][number]

function professional(id: string, spokenLanguages: Locale[], gender = Gender.Unknown) {
    return { id, spokenLanguages, gender, specialties: [Specialty.Dentistry] }
}

function facility(id: string, cityEn: string, overrides: Partial<Facility> = {}): Facility {
    return {
        id,
        nameEn: `Clinic ${id}`,
        contact: { address: { cityEn, cityJa: `${cityEn}区`, prefectureEn: 'Tokyo' } },
        healthcareProfessionals: [],
        ...overrides
    } as Facility
}

function facet(kind: FacetPage['kind'], facilities: Facility[], locale?: Locale): FacetPage {
    return {
        kind,
        prefectureSlug: 'tokyo',
        prefectureEn: 'Tokyo',
        prefectureJa: '東京都',
        path: '/tokyo/dentistry',
        slug: 'dentistry',
        label: 'Dentistry',
        locale,
        professionalCount: 4,
        facilities
    }
}

describe('facetIntroStats', () => {
    const clinics = [
        facility('a', 'Minato', {
            japaneseInsurance: JapaneseInsurance.Accepted,
            paymentOptions: [{ paymentType: PaymentType.CreditCard }],
            openingHours: [{ day: OpeningDay.Saturday, opens: '09:00', closes: '12:00' }],
            healthcareProfessionals: [
                professional('p1', [Locale.EnUs, Locale.JaJp, Locale.ZhCn], Gender.Female),
                professional('p2', [Locale.EnUs, Locale.KoKr])
            ]
        } as Partial<Facility>),
        facility('b', 'Minato', {
            japaneseInsurance: JapaneseInsurance.NotAccepted,
            openingHours: [{ day: OpeningDay.Monday, opens: '09:00', closes: '12:00' }],
            healthcareProfessionals: [professional('p3', [Locale.EnUs, Locale.ZhCn], Gender.Female)]
        } as Partial<Facility>),
        facility('c', 'Shibuya', {
            healthcareProfessionals: [professional('p1', [Locale.EnUs, Locale.JaJp, Locale.ZhCn], Gender.Female)]
        } as Partial<Facility>)
    ]

    it('counts only answers on record', () => {
        const stats = facetIntroStats(facet('specialty', clinics))

        expect(stats.clinicCount).to.equal(3)
        expect(stats.professionalCount).to.equal(4)
        expect(stats.insuranceAcceptedCount).to.equal(1)
        expect(stats.insuranceNotAcceptedCount).to.equal(1)
        expect(stats.paymentKnownCount).to.equal(1)
        expect(stats.creditCardCount).to.equal(1)
        expect(stats.hoursKnownCount).to.equal(2)
        expect(stats.weekendCount).to.equal(1)
    })

    it('names the busiest cities first and counts each professional once', () => {
        const stats = facetIntroStats(facet('specialty', clinics))

        expect(stats.cityCount).to.equal(2)
        expect(stats.cities.map(city => city.cityEn)).to.deep.equal(['Minato', 'Shibuya'])
        expect(stats.femaleCount).to.equal(2)
    })

    it('counts one city when clinics spell it with different capitals', () => {
        const stats = facetIntroStats(facet('specialty', [facility('x', 'Minato'), facility('y', 'minato')]))

        expect(stats.cityCount).to.equal(1)
        expect(stats.cities.map(city => city.clinicCount)).to.deep.equal([2])
    })

    it('lists other languages, leaving out Japanese and the facet language', () => {
        expect(facetIntroStats(facet('specialty', clinics)).otherLanguages)
            .to.deep.equal([Locale.EnUs, Locale.ZhCn, Locale.KoKr])
        expect(facetIntroStats(facet('language', clinics, Locale.EnUs)).otherLanguages)
            .to.deep.equal([Locale.ZhCn, Locale.KoKr])
    })

    it('does not count women on a gender page, which already filters by gender', () => {
        expect(facetIntroStats(facet('gender', clinics)).femaleCount).to.equal(undefined)
    })

    it('names at most a few cities', () => {
        const many = ['A', 'B', 'C', 'D', 'E'].map(name => facility(name, name))
        const stats = facetIntroStats(facet('specialty', many))

        expect(stats.cityCount).to.equal(5)
        expect(stats.cities).to.have.length(FACET_INTRO_CITY_LIMIT)
    })
})
