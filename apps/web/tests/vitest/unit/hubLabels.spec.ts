/// <reference types="vitest/globals" />
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'chai'
import { Locale, Specialty } from '@findadoc/graphql'
import { chinesePlaceName, PLACE_NAME_FORM_COUNTS } from '@findadoc/web-base/utils/chinesePlaceName'
import { cardAddressSummary, hubFacetLabel, hubPlaceName, specialtyMessageKey } from '@findadoc/web-base/utils/hubLabels'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../../..')
type SpecialtyMessages = { specialties: Record<string, string> }
const readLocale = (file: string) =>
    JSON.parse(readFileSync(join(rootDir, `i18n/locales/${file}.json`), 'utf8')) as SpecialtyMessages
const en = readLocale('en')

const fakeMessages: Record<string, string> = {
    'specialties.dentistry': '牙科',
    'specialties.obstetricsAndGynecology': '妇产科'
}
const t = (key: string) => fakeMessages[key] ?? key

describe('hubPlaceName', () => {
    it('uses the kanji name for Japanese readers', () => {
        expect(hubPlaceName('Tokyo', '東京都', 'ja-JP')).to.equal('東京都')
        expect(hubPlaceName('Aichi', '愛知県', 'ja-JP')).to.equal('愛知県')
    })

    it('writes the kanji name in Simplified forms for Chinese readers', () => {
        expect(hubPlaceName('Tokyo', '東京都', 'zh-CN')).to.equal('东京都')
        expect(hubPlaceName('Aichi', '愛知県', 'zh-CN')).to.equal('爱知县')
        expect(hubPlaceName('Kagoshima', '鹿児島県', 'zh-CN')).to.equal('鹿儿岛县')
        expect(hubPlaceName('Okinawa', '沖縄県', 'zh-CN')).to.equal('冲绳县')
        expect(hubPlaceName('Minato', '港区', 'zh-CN')).to.equal('港区')
    })

    it('uses the romaji name for every other locale, and when there is no kanji name', () => {
        expect(hubPlaceName('Tokyo', '東京都', 'ko-KR')).to.equal('Tokyo')
        expect(hubPlaceName('Tokyo', '東京都', 'en-US')).to.equal('Tokyo')
        expect(hubPlaceName('Tokyo', '', 'zh-CN')).to.equal('Tokyo')
    })
})

describe('cardAddressSummary', () => {
    const minato = { cityEn: 'Minato', cityJa: '港区', prefectureEn: 'Tokyo', prefectureJa: '東京都' }

    it('writes the kanji, prefecture first, for Japanese and Simplified for Chinese', () => {
        expect(cardAddressSummary(minato, 'ja-JP', true)).to.equal('東京都港区')
        expect(cardAddressSummary(minato, 'zh-CN', false)).to.equal('东京都港区')
        expect(cardAddressSummary(minato, 'en-US', false)).to.equal('Minato, Tokyo')
    })

    it('keeps the romaji line in Chinese when the city has no kanji name, so the city is not lost', () => {
        const romajiCity = { ...minato, cityJa: '' }

        expect(cardAddressSummary(romajiCity, 'zh-CN', false)).to.equal('Minato, Tokyo')
    })
})

describe('chinesePlaceName', () => {
    it('pairs every Japanese form with one Simplified form', () => {
        expect(PLACE_NAME_FORM_COUNTS.simplified).to.equal(PLACE_NAME_FORM_COUNTS.japanese)
    })

    it('writes cities and wards in Simplified forms and keeps kana and Japanese-only characters', () => {
        expect(chinesePlaceName('広島県')).to.equal('广岛县')
        expect(chinesePlaceName('横浜市')).to.equal('横滨市')
        expect(chinesePlaceName('兵庫県')).to.equal('兵库县')
        expect(chinesePlaceName('栃木県')).to.equal('栃木县')
        expect(chinesePlaceName('いちき串木野市')).to.equal('いちき串木野市')
    })
})

describe('specialtyMessageKey', () => {
    it('names a specialties message for every specialty', () => {
        for (const specialty of Object.values(Specialty)) {
            expect(en.specialties, specialty).to.have.property(specialtyMessageKey(specialty))
        }
        expect(specialtyMessageKey(Specialty.ObstetricsAndGynecology)).to.equal('obstetricsAndGynecology')
    })
})

describe('hubFacetLabel', () => {
    const dentistry = { kind: 'specialty' as const, label: 'Dentistry', specialty: Specialty.Dentistry }

    it('keeps the indexed English label on the English site', () => {
        expect(hubFacetLabel(dentistry, 'en-US', t)).to.equal('Dentistry')
    })

    it('names a specialty from the locale messages elsewhere', () => {
        expect(hubFacetLabel(dentistry, 'zh-CN', t)).to.equal('牙科')
    })

    it('names the department, not the practitioner, in the Chinese, Vietnamese, and Korean hubs', () => {
        const practitionerWords = { cn: /医生|医师|牙医/, vi: /Bác sĩ|Nha sĩ/, ko: /전문의|의사/ }
        for (const [file, practitioner] of Object.entries(practitionerWords)) {
            const { specialties } = readLocale(file)
            for (const specialty of [Specialty.Dermatology, Specialty.Dentistry, Specialty.Pediatrics, Specialty.Surgery]) {
                const label = specialties[specialtyMessageKey(specialty)]
                expect(label, `${file} ${specialty}`).to.be.a('string').and.not.match(practitioner)
            }
        }
    })

    it('names a language in the reader\'s language', () => {
        const english = { kind: 'language' as const, label: 'English', locale: Locale.EnUs }

        expect(hubFacetLabel(english, 'en-US', t)).to.equal('English')
        expect(hubFacetLabel(english, 'ja-JP', t)).to.equal('英語')
    })
})
