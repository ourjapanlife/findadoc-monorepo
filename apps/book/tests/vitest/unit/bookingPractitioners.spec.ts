import { describe, expect, it } from 'vitest'
import { Locale, type BookingPractitioner } from '@findadoc/graphql'
import { sortedPractitioners } from '@findadoc/web-base/utils/booking/practitioners'

function practitioner(id: string, romaji: [string, string], japanese: [string, string]): BookingPractitioner {
    return {
        id,
        hasOwnSchedule: false,
        specialties: [],
        spokenLanguages: [],
        names: [
            { locale: Locale.EnUs, firstName: romaji[0], lastName: romaji[1] },
            { locale: Locale.JaJp, firstName: japanese[0], lastName: japanese[1] }
        ]
    }
}

const doctors = [
    practitioner('1', ['Taro', 'Yamada'], ['太郎', 'やまだ']),
    practitioner('2', ['Hana', 'Aoki'], ['花', 'あおき'])
]

describe('sortedPractitioners', () => {
    it('sorts two doctors with an i18n locale code instead of throwing', () => {
        expect(sortedPractitioners(doctors, Locale.EnUs).map(doctor => doctor.id)).toEqual(['2', '1'])
    })

    it('sorts by the Japanese name on a Japanese page', () => {
        expect(sortedPractitioners(doctors, Locale.JaJp).map(doctor => doctor.id)).toEqual(['2', '1'])
    })
})
