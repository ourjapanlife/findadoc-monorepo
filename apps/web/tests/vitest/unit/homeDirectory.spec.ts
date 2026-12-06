/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    ALL_PREFECTURES,
    allPrefectureHubs,
    areaPrefectureLink,
    categorySpecialtyLink,
    homeAreaPrefectures,
    HOME_POPULAR_LANGUAGE_LIMIT,
    HOME_POPULAR_LIMIT,
    homePopularLinks,
    prefectureOptionLabel,
    SEARCHABLE_LANGUAGES,
    TOP_PREFECTURES,
    totalFacilities,
    type PrefectureEntry
} from '@/utils/homeDirectory'
import { Specialty, Locale } from '@findadoc/graphql'
import { listPrefectureJapanEn, listPrefectureJapanJa } from '@/utils/prefectureNames'

function prefecture(name: string): PrefectureEntry {
    const entry = ALL_PREFECTURES.find(item => item.name === name)
    if (!entry) {
        throw new Error(`missing prefecture ${name}`)
    }
    return entry
}

const tokyo = prefecture('Tokyo')
const osaka = prefecture('Osaka')

describe('ALL_PREFECTURES', () => {
    // The hand-measured fallback had no Hiroshima, so the pickers dropped it.
    it('lists every prefecture once, in code order, with its standard names', () => {
        expect(ALL_PREFECTURES.map(entry => entry.name)).to.deep.equal([...listPrefectureJapanEn])
        expect(ALL_PREFECTURES.map(entry => entry.nameJa)).to.deep.equal([...listPrefectureJapanJa])
    })

    it('writes no count by hand', () => {
        expect(ALL_PREFECTURES.every(entry => entry.approximateFacilities === undefined)).to.equal(true)
    })
})

describe('allPrefectureHubs', () => {
    it('lists every generated prefecture hub north to south, whatever its size', () => {
        const byVolume = [prefecture('Tokyo'), prefecture('Saga'), prefecture('Aomori'), prefecture('Iwate')]

        const hubs = allPrefectureHubs(['/tokyo', '/aomori', '/iwate', '/saga'], byVolume)

        expect(hubs.map(entry => entry.name)).to.deep.equal(['Aomori', 'Iwate', 'Tokyo', 'Saga'])
    })

    it('leaves out a prefecture this build has no hub for', () => {
        expect(allPrefectureHubs(['/tokyo'], [prefecture('Tokyo'), prefecture('Saga')]).map(entry => entry.name))
            .to.deep.equal(['Tokyo'])
    })

    it('lists nothing outside generate', () => {
        expect(allPrefectureHubs(null, [prefecture('Tokyo')])).to.deep.equal([])
    })

    it('starts from every prefecture, so a generated hub missing from the stats is still listed', () => {
        expect(allPrefectureHubs(['/tokyo', '/osaka']).map(entry => entry.name)).to.deep.equal(['Tokyo', 'Osaka'])
    })
})

describe('prefectureOptionLabel', () => {
    it('shows the count only when the directory gave one', () => {
        expect(prefectureOptionLabel({ name: 'Hiroshima', nameJa: '広島県', approximateFacilities: 24 }, 'en-US'))
            .to.equal('Hiroshima (24)')
        expect(prefectureOptionLabel({ name: 'Hiroshima', nameJa: '広島県', approximateFacilities: 24 }, 'ja-JP'))
            .to.equal('広島県 (24)')
        expect(prefectureOptionLabel({ name: 'Hiroshima', nameJa: '広島県' }, 'en-US')).to.equal('Hiroshima')
    })

    it('uses the place name in Simplified characters for Chinese readers and romaji for the rest, as the hubs do', () => {
        const entry = { name: 'Tokyo', nameJa: '東京都' }

        expect(prefectureOptionLabel(entry, 'zh-CN')).to.equal('东京都')
        expect(prefectureOptionLabel(entry, 'ko-KR')).to.equal('Tokyo')
        expect(prefectureOptionLabel(entry, 'vi-VN')).to.equal('Tokyo')
    })
})

describe('totalFacilities', () => {
    it('sums a region only when every prefecture has a count', () => {
        expect(totalFacilities([
            { name: 'Osaka', nameJa: '大阪府', approximateFacilities: 30 },
            { name: 'Kyoto', nameJa: '京都府', approximateFacilities: 12 }
        ])).to.equal(42)
        expect(totalFacilities([
            { name: 'Osaka', nameJa: '大阪府', approximateFacilities: 30 },
            { name: 'Kyoto', nameJa: '京都府' }
        ])).to.equal(undefined)
    })
})

describe('areaPrefectureLink', () => {
    it('points at the prefecture hub when generate has not filtered the list', () => {
        expect(areaPrefectureLink(tokyo, null)).to.equal('/tokyo')
        expect(areaPrefectureLink(osaka, undefined)).to.equal('/osaka')
    })

    it('keeps hubs that exist in this generate and sends the rest to search', () => {
        const generated = ['/tokyo', '/hokkaido']

        expect(areaPrefectureLink(tokyo, generated)).to.equal('/tokyo')
        expect(areaPrefectureLink(osaka, generated)).to.deep.equal({
            path: '/search',
            query: { prefecture: 'osaka' }
        })
    })

    it('sends every chip to search when generate found no prefecture hubs', () => {
        expect(areaPrefectureLink(tokyo, [])).to.deep.equal({
            path: '/search',
            query: { prefecture: 'tokyo' }
        })
    })
})

describe('homeAreaPrefectures', () => {
    it('shows the static top eight outside generate', () => {
        expect(homeAreaPrefectures(null)).to.equal(TOP_PREFECTURES)
        expect(homeAreaPrefectures(undefined)).to.equal(TOP_PREFECTURES)
    })

    it('keeps volume order among hubs this generate actually built', () => {
        expect(homeAreaPrefectures(['/osaka', '/tokyo']).map(entry => entry.name))
            .to.deep.equal(['Tokyo', 'Osaka'])
    })

    it('falls back to generated hubs outside the top eight when the seed missed them', () => {
        expect(homeAreaPrefectures(['/hiroshima']).map(entry => entry.name))
            .to.deep.equal(['Hiroshima'])
    })

    it('keeps the static top eight when generate found no hubs', () => {
        expect(homeAreaPrefectures([])).to.equal(TOP_PREFECTURES)
    })
})

describe('categorySpecialtyLink', () => {
    it('prefers the Tokyo specialty facet outside generate', () => {
        expect(categorySpecialtyLink(Specialty.Dentistry, null)).to.equal('/tokyo/dentistry')
        expect(categorySpecialtyLink(Specialty.Dentistry, undefined)).to.equal('/tokyo/dentistry')
    })

    it('uses a Tokyo facet from this generate, or another prefecture, else search', () => {
        expect(categorySpecialtyLink(Specialty.Dentistry, ['/tokyo/dentistry', '/osaka/dentistry']))
            .to.equal('/tokyo/dentistry')
        expect(categorySpecialtyLink(Specialty.Dentistry, ['/osaka/dentistry']))
            .to.equal('/osaka/dentistry')
        expect(categorySpecialtyLink(Specialty.Dentistry, [])).to.deep.equal({
            path: '/search',
            query: { specialty: 'dentistry' }
        })
    })
})

describe('SEARCHABLE_LANGUAGES', () => {
    it('lists English, then Japanese, then languages by foreign-resident population', () => {
        expect(SEARCHABLE_LANGUAGES[0]).to.equal(Locale.EnUs)
        expect(SEARCHABLE_LANGUAGES[1]).to.equal(Locale.JaJp)
        expect(SEARCHABLE_LANGUAGES.indexOf(Locale.ZhCn)).to.be.lessThan(
            SEARCHABLE_LANGUAGES.indexOf(Locale.KoKr)
        )
        expect(SEARCHABLE_LANGUAGES.indexOf(Locale.KoKr)).to.be.lessThan(
            SEARCHABLE_LANGUAGES.indexOf(Locale.TlPh)
        )
    })
})

describe('homePopularLinks (#344, #368)', () => {
    it('links only the gender pages this build generated, in area order, female first', () => {
        const links = homePopularLinks(
            ['/osaka/male-doctors', '/tokyo/dentistry', '/tokyo/male-doctors', '/tokyo/female-doctors'],
            [tokyo, osaka]
        )

        expect(links.map(link => link.path)).to.deep.equal([
            '/tokyo/female-doctors',
            '/tokyo/male-doctors',
            '/osaka/male-doctors'
        ])
    })

    it('leads with the English-speaking pages this build generated', () => {
        const links = homePopularLinks(
            ['/osaka/english-speaking', '/tokyo/female-doctors', '/tokyo/english-speaking', '/osaka/korean-speaking'],
            [tokyo, osaka]
        )

        expect(links.map(link => link.path)).to.deep.equal([
            '/tokyo/english-speaking',
            '/osaka/english-speaking',
            '/tokyo/female-doctors'
        ])
        expect(links.at(0)).to.include({ kind: 'language', locale: Locale.EnUs })
    })

    it('keeps room for gender pages and stays within the limit', () => {
        const areas = homeAreaPrefectures(null)
        const generated = areas.flatMap(area => {
            const slug = area.name.toLowerCase()
            return [`/${slug}/english-speaking`, `/${slug}/female-doctors`, `/${slug}/male-doctors`]
        })
        const links = homePopularLinks(generated, areas)

        expect(links).to.have.length(HOME_POPULAR_LIMIT)
        expect(links.filter(link => link.kind === 'language')).to.have.length(HOME_POPULAR_LANGUAGE_LIMIT)
        expect(links.slice(HOME_POPULAR_LANGUAGE_LIMIT).every(link => link.kind === 'gender')).to.equal(true)
    })

    it('shows nothing when generate built no language or gender page', () => {
        expect(homePopularLinks([], [tokyo, osaka])).to.deep.equal([])
    })

    it('offers Tokyo outside generate, where the list is unknown', () => {
        expect(homePopularLinks(null, [osaka, tokyo]).map(link => link.path)).to.deep.equal([
            '/tokyo/english-speaking',
            '/tokyo/female-doctors',
            '/tokyo/male-doctors'
        ])
    })
})
