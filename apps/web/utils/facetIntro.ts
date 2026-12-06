import { Gender, JapaneseInsurance, Locale, OpeningDay, PaymentType } from '@findadoc/graphql'
import { locationCitySlug } from './clinicPath'
import type { FacetPage } from './facetIndex'

/** Cities named in a facet intro, busiest first (#365). */
export const FACET_INTRO_CITY_LIMIT = 3

/** Other languages named in a facet intro, most spoken first (#365). */
export const FACET_INTRO_LANGUAGE_LIMIT = 4

export type FacetIntroCity = {
    cityEn: string
    cityJa: string
    clinicCount: number
}

/**
 * Facts a facet page states about its own list (#365, #371). Every number counts only an answer
 * on record: a clinic with unknown insurance, payment or hours counts toward none of them.
 */
export type FacetIntroStats = {
    clinicCount: number
    professionalCount: number
    cityCount: number
    cities: FacetIntroCity[]
    /** Languages the listed professionals speak, besides Japanese and the facet's own language. */
    otherLanguages: Locale[]
    insuranceAcceptedCount: number
    insuranceNotAcceptedCount: number
    /** Clinics with any payment option on record; an empty list is unknown (#20). */
    paymentKnownCount: number
    creditCardCount: number
    /** Clinics with any opening hours on record; an empty list is unknown (#294). */
    hoursKnownCount: number
    weekendCount: number
    /** Undefined on a gender facet, where it would only repeat the page's own filter. */
    femaleCount?: number
}

type FacetFacility = FacetPage['facilities'][number]

const WEEKEND_DAYS: ReadonlySet<OpeningDay> = new Set([OpeningDay.Saturday, OpeningDay.Sunday])

function compareText(left: string, right: string): number {
    return left.localeCompare(right, 'en', { sensitivity: 'base' })
}

function facetCities(facilities: readonly FacetFacility[]): FacetIntroCity[] {
    const byCity = new Map<string, FacetIntroCity>()
    for (const facility of facilities) {
        const address = facility.contact?.address
        const cityEn = address?.cityEn?.trim() ?? ''
        if (!cityEn) {
            continue
        }
        // One city per hub slug, as the city hubs group them: `Minato` and `minato` are one city.
        const key = locationCitySlug(cityEn)
        const entry = byCity.get(key) ?? { cityEn, cityJa: address?.cityJa?.trim() ?? '', clinicCount: 0 }
        entry.clinicCount += 1
        byCity.set(key, entry)
    }
    return [...byCity.values()].sort((left, right) =>
        right.clinicCount - left.clinicCount || compareText(left.cityEn, right.cityEn))
}

function otherLanguages(facet: FacetPage): Locale[] {
    const counts = new Map<Locale, number>()
    const seen = new Set<string>()
    for (const facility of facet.facilities) {
        for (const professional of facility.healthcareProfessionals) {
            if (seen.has(professional.id)) {
                continue
            }
            seen.add(professional.id)
            for (const language of new Set(professional.spokenLanguages ?? [])) {
                if (language === Locale.JaJp || language === facet.locale) {
                    continue
                }
                counts.set(language, (counts.get(language) ?? 0) + 1)
            }
        }
    }
    return [...counts.entries()]
        .sort((left, right) => right[1] - left[1] || compareText(left[0], right[0]))
        .slice(0, FACET_INTRO_LANGUAGE_LIMIT)
        .map(([language]) => language)
}

function countFacilities(facilities: readonly FacetFacility[], matches: (facility: FacetFacility) => boolean) {
    return facilities.filter(matches).length
}

function femaleCount(facet: FacetPage): number | undefined {
    if (facet.kind === 'gender') {
        return undefined
    }
    const female = new Set<string>()
    for (const facility of facet.facilities) {
        for (const professional of facility.healthcareProfessionals) {
            if (professional.gender === Gender.Female) {
                female.add(professional.id)
            }
        }
    }
    return female.size
}

/** The numbers behind a facet page's intro and FAQ, from the facet's own clinics and professionals. */
export function facetIntroStats(facet: FacetPage): FacetIntroStats {
    const facilities = facet.facilities
    const cities = facetCities(facilities)

    return {
        clinicCount: facilities.length,
        professionalCount: facet.professionalCount,
        cityCount: cities.length,
        cities: cities.slice(0, FACET_INTRO_CITY_LIMIT),
        otherLanguages: otherLanguages(facet),
        insuranceAcceptedCount: countFacilities(
            facilities,
            facility => facility.japaneseInsurance === JapaneseInsurance.Accepted
        ),
        insuranceNotAcceptedCount: countFacilities(
            facilities,
            facility => facility.japaneseInsurance === JapaneseInsurance.NotAccepted
        ),
        paymentKnownCount: countFacilities(facilities, facility => (facility.paymentOptions ?? []).length > 0),
        creditCardCount: countFacilities(
            facilities,
            facility => (facility.paymentOptions ?? []).some(option => option.paymentType === PaymentType.CreditCard)
        ),
        hoursKnownCount: countFacilities(facilities, facility => (facility.openingHours ?? []).length > 0),
        weekendCount: countFacilities(
            facilities,
            facility => (facility.openingHours ?? []).some(block => WEEKEND_DAYS.has(block.day))
        ),
        femaleCount: femaleCount(facet)
    }
}
