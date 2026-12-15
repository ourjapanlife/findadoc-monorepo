/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    PREFECTURE_OPTIONS,
    cityAfterPick,
    cityPickRequired,
    hasUnverifiedCity,
    prefectureOptionValue,
    prefecturePair,
    unverifiedCityLabel
} from '~/utils/facilityFormLocation'
import { filterCityOptions, type CityOption } from '@findadoc/web-base/utils/cityOptions'

const minato: CityOption = { id: 'minato', nameEn: 'Minato', nameJa: '港区', slug: 'minato', prefectureEn: 'Tokyo' }
const chuo: CityOption = { id: 'chuo', nameEn: 'Chuo', nameJa: '中央区', slug: 'chuo', prefectureEn: 'Tokyo' }
const shinagawa: CityOption = {
    id: 'shinagawa',
    nameEn: 'Shinagawa',
    nameJa: '品川区',
    slug: 'shinagawa',
    prefectureEn: 'Tokyo'
}

describe('prefecture select', () => {
    it('has one option per prefecture, labelled in both languages', () => {
        expect(PREFECTURE_OPTIONS).to.have.length(47)
        expect(PREFECTURE_OPTIONS.find(option => option.value === 'Tokyo')?.label).to.equal('Tokyo · 東京都')
    })

    it('sets the English and Japanese names together', () => {
        expect(prefecturePair('Osaka')).to.deep.equal({ prefectureEn: 'Osaka', prefectureJa: '大阪府' })
        expect(prefecturePair('')).to.deep.equal({ prefectureEn: '', prefectureJa: '' })
    })

    it('selects a stored prefecture whatever its case', () => {
        expect(prefectureOptionValue(' tokyo ')).to.equal('Tokyo')
        expect(prefectureOptionValue('Tokyo-to')).to.equal('')
    })
})

describe('cityAfterPick', () => {
    const tokyo = { prefectureEn: 'Tokyo', prefectureJa: '東京都' }

    it('stores the official city in both languages', () => {
        expect(cityAfterPick(minato, tokyo)).to.deep.equal({ cityId: 'minato', cityEn: 'Minato', cityJa: '港区' })
    })

    it('brings back the saved city when a pick is cleared in the same prefecture', () => {
        const saved = { ...tokyo, cityEn: 'Minato City', cityJa: '港区' }
        expect(cityAfterPick(null, tokyo, saved)).to.deep.equal({ cityId: '', cityEn: 'Minato City', cityJa: '港区' })
    })

    it('brings back the saved official city when the prefecture returns to the saved one', () => {
        const saved = { ...tokyo, cityId: 'minato', cityEn: 'Minato', cityJa: '港区' }
        const osaka = { prefectureEn: 'Osaka', prefectureJa: '大阪府' }

        expect(cityAfterPick(null, osaka, saved)).to.deep.equal({ cityId: '', cityEn: '', cityJa: '' })
        expect(cityAfterPick(null, tokyo, saved)).to.deep.equal({ cityId: 'minato', cityEn: 'Minato', cityJa: '港区' })
    })

    it('empties the city when the prefecture changed', () => {
        const saved = { ...tokyo, cityEn: 'Minato City', cityJa: '港区' }
        expect(cityAfterPick(null, { prefectureEn: 'Osaka', prefectureJa: '大阪府' }, saved))
            .to.deep.equal({ cityId: '', cityEn: '', cityJa: '' })
    })
})

describe('hasUnverifiedCity', () => {
    it('flags a city saved as text with no official row', () => {
        const legacy = { cityId: '', cityEn: 'Minato City', cityJa: '港区' }
        expect(hasUnverifiedCity(legacy)).to.equal(true)
        expect(unverifiedCityLabel(legacy)).to.equal('Minato City / 港区')
    })

    it('does not flag a picked city or an empty one', () => {
        expect(hasUnverifiedCity({ cityId: 'minato', cityEn: 'Minato', cityJa: '港区' })).to.equal(false)
        expect(hasUnverifiedCity({ cityId: '', cityEn: '', cityJa: '' })).to.equal(false)
    })
})

describe('cityPickRequired', () => {
    it('lets a legacy city with both names stay without a pick', () => {
        expect(cityPickRequired({ cityId: '', cityEn: 'Minato City', cityJa: '港区' })).to.equal(false)
    })

    it('asks for a pick when a legacy city is missing a name, since Update would refuse it', () => {
        expect(cityPickRequired({ cityId: '', cityEn: 'Minato City', cityJa: '' })).to.equal(true)
        expect(cityPickRequired({ cityId: '', cityEn: '', cityJa: '港区' })).to.equal(true)
    })

    it('requires a city that is picked or empty', () => {
        expect(cityPickRequired({ cityId: 'minato', cityEn: 'Minato', cityJa: '港区' })).to.equal(true)
        expect(cityPickRequired({ cityId: '', cityEn: '', cityJa: '' })).to.equal(true)
    })
})

describe('filterCityOptions', () => {
    const cities = [chuo, minato, shinagawa]

    it('lists every city for an empty query', () => {
        expect(filterCityOptions(cities, ' ')).to.deep.equal(cities)
    })

    it('finds a city by English name with a suffix, by Japanese name, or by part of a name', () => {
        expect(filterCityOptions(cities, 'Minato City')).to.deep.equal([minato])
        expect(filterCityOptions(cities, 'minato-ku')).to.deep.equal([minato])
        expect(filterCityOptions(cities, '品川')).to.deep.equal([shinagawa])
        expect(filterCityOptions(cities, 'gawa')).to.deep.equal([shinagawa])
    })

    it('puts names that start with the query first', () => {
        const ota: CityOption = { id: 'ota', nameEn: 'Ota', nameJa: '大田区', slug: 'ota', prefectureEn: 'Tokyo' }
        const koto: CityOption = { id: 'koto', nameEn: 'Koto', nameJa: '江東区', slug: 'koto', prefectureEn: 'Tokyo' }
        expect(filterCityOptions([koto, ota], 'ot')).to.deep.equal([ota, koto])
    })
})
