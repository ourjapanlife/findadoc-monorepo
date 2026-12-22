/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    combinationFacetLinks,
    cityHubCrumbs,
    facilityCrumbs,
    facilityFacetLinks,
    facetCrumbs,
    prefectureHubCrumbs,
    professionalCrumbs,
    professionalFacetLinks,
    RELATED_LINK_LIMIT,
    relatedFacetLinks,
    siblingCityLinks,
    type FacetIndexByPrefecture
} from '@/utils/directoryLinks'
import { buildFacetIndex } from '@/utils/facetIndex'
import { Gender, Locale, Specialty } from '@findadoc/graphql'

function professional(
    id: string,
    specialties: Specialty[],
    languages: Locale[]
) {
    return {
        id,
        specialties,
        spokenLanguages: languages,
        updatedDate: '2026-08-01T00:00:00.000Z'
    }
}

function facility(
    id: string,
    prefectureEn: string,
    cityEn: string,
    professionals: ReturnType<typeof professional>[]
) {
    return {
        id,
        nameEn: id,
        nameJa: id,
        contact: {
            address: {
                prefectureEn,
                cityEn,
                prefectureJa: `${prefectureEn}-ja`,
                cityJa: `${cityEn}-ja`
            }
        },
        healthcareProfessionals: professionals,
        updatedDate: '2026-08-01T00:00:00.000Z'
    }
}

function threeOf(
    prefix: string,
    specialties: Specialty[],
    languages: Locale[]
) {
    return [
        professional(`${prefix}-1`, specialties, languages),
        professional(`${prefix}-2`, specialties, languages),
        professional(`${prefix}-3`, specialties, languages)
    ]
}

describe('directory breadcrumb trails', () => {
    it('builds Home → prefecture → city → facility and omits missing hubs', () => {
        expect(facilityCrumbs({
            homeLabel: 'Home',
            prefectureLabel: 'Tokyo',
            prefecturePath: '/tokyo',
            cityLabel: 'Shibuya',
            cityPath: '/tokyo/shibuya',
            facilityLabel: 'Clinic'
        })).to.deep.equal([
            { label: 'Home', to: '/' },
            { label: 'Tokyo', to: '/tokyo' },
            { label: 'Shibuya', to: '/tokyo/shibuya' },
            { label: 'Clinic' }
        ])

        expect(facilityCrumbs({
            homeLabel: 'Home',
            prefectureLabel: '',
            cityLabel: '',
            facilityLabel: 'Clinic'
        })).to.deep.equal([
            { label: 'Home', to: '/' },
            { label: 'Clinic' }
        ])
    })

    it('marks hub and facet current pages as the last crumb without a link', () => {
        expect(prefectureHubCrumbs({ homeLabel: 'Home', prefectureLabel: 'Tokyo' }))
            .to.deep.equal([
                { label: 'Home', to: '/' },
                { label: 'Tokyo' }
            ])
        expect(cityHubCrumbs({
            homeLabel: 'Home',
            prefectureLabel: 'Tokyo',
            prefecturePath: '/tokyo',
            cityLabel: 'Shibuya'
        })).to.deep.equal([
            { label: 'Home', to: '/' },
            { label: 'Tokyo', to: '/tokyo' },
            { label: 'Shibuya' }
        ])
        expect(facetCrumbs({
            homeLabel: 'Home',
            prefectureLabel: 'Tokyo',
            prefecturePath: '/tokyo',
            facetLabel: 'Dentistry'
        })).to.deep.equal([
            { label: 'Home', to: '/' },
            { label: 'Tokyo', to: '/tokyo' },
            { label: 'Dentistry' }
        ])
        expect(facetCrumbs({
            homeLabel: 'Home',
            prefectureLabel: 'Tokyo',
            prefecturePath: '/tokyo',
            parentFacetLabel: 'English-speaking',
            parentFacetPath: '/tokyo/english-speaking',
            facetLabel: 'Dentistry'
        })).to.deep.equal([
            { label: 'Home', to: '/' },
            { label: 'Tokyo', to: '/tokyo' },
            { label: 'English-speaking', to: '/tokyo/english-speaking' },
            { label: 'Dentistry' }
        ])
        expect(professionalCrumbs({
            homeLabel: 'Home',
            prefectureLabel: 'Tokyo',
            prefecturePath: '/tokyo',
            cityLabel: 'Shibuya',
            cityPath: '/tokyo/shibuya',
            professionalLabel: 'Dr A'
        })).to.deep.equal([
            { label: 'Home', to: '/' },
            { label: 'Tokyo', to: '/tokyo' },
            { label: 'Shibuya', to: '/tokyo/shibuya' },
            { label: 'Dr A' }
        ])
        expect(professionalCrumbs({
            homeLabel: 'Home',
            prefectureLabel: 'Tokyo',
            prefecturePath: '/tokyo',
            professionalLabel: 'Dr A'
        })).to.deep.equal([
            { label: 'Home', to: '/' },
            { label: 'Tokyo', to: '/tokyo' },
            { label: 'Dr A' }
        ])
    })
})

describe('siblingCityLinks', () => {
    it('lists other indexable cities in the prefecture, busiest first', () => {
        const links = siblingCityLinks(
            { path: '/tokyo/shibuya' },
            [
                {
                    path: '/tokyo/shibuya',
                    cityEn: 'Shibuya',
                    cityJa: '渋谷',
                    facilities: [{}, {}]
                },
                {
                    path: '/tokyo/nakano',
                    cityEn: 'Nakano',
                    cityJa: '中野',
                    facilities: [{}]
                },
                {
                    path: '/tokyo/setagaya',
                    cityEn: 'Setagaya',
                    cityJa: '世田谷',
                    facilities: [{}, {}, {}]
                },
                {
                    path: '/tokyo/meguro',
                    cityEn: 'Meguro',
                    cityJa: '目黒',
                    facilities: [{}, {}]
                }
            ]
        )

        // Nakano (1 facility) is noindex — omit it; Shibuya is the current city.
        expect(links.map(link => link.path)).to.deep.equal([
            '/tokyo/setagaya',
            '/tokyo/meguro'
        ])
        expect(links[0]).to.deep.include({
            label: 'Setagaya',
            labelJa: '世田谷',
            facilityCount: 3
        })
    })
})

describe('relatedFacetLinks', () => {
    const facilities = [
        facility('tokyo-dent', 'Tokyo', 'Shibuya', threeOf('td', [Specialty.Dentistry], [Locale.EnUs])),
        facility('tokyo-psych', 'Tokyo', 'Nakano', threeOf('tp', [Specialty.Psychiatry], [Locale.JaJp])),
        facility('osaka-dent', 'Osaka', 'Namba', threeOf('od', [Specialty.Dentistry], [Locale.EnUs])),
        facility('fukuoka-dent', 'Fukuoka', 'Hakata', [
            ...threeOf('fd', [Specialty.Dentistry], [Locale.EnUs]),
            professional('fd-4', [Specialty.Dentistry], [Locale.EnUs])
        ])
    ]
    const { byPrefecture } = buildFacetIndex(facilities)
    const tokyo = byPrefecture.tokyo!
    const tokyoDentistry = tokyo.specialties.find(facet => facet.specialty === Specialty.Dentistry)!

    it('lists other specialties in the same prefecture and the same specialty elsewhere', () => {
        const related = relatedFacetLinks(tokyoDentistry, byPrefecture)

        expect(related.samePlace.map(link => link.path)).to.deep.equal(['/tokyo/psychiatry'])
        expect(related.nearbySame.map(link => link.path)).to.deep.equal([
            '/fukuoka/dentistry',
            '/osaka/dentistry'
        ])
        expect(related.nearbySame[0]?.label).to.equal('Fukuoka')
        expect(related.nearbySame[0]?.labelJa).to.equal('Fukuoka-ja')
    })

    it('lists other languages in the same prefecture for a language facet', () => {
        const tokyoEnglish = tokyo.languages.find(facet => facet.locale === Locale.EnUs)!
        const related = relatedFacetLinks(tokyoEnglish, byPrefecture)

        expect(related.samePlace.map(link => link.path).sort()).to.deep.equal(
            tokyo.languages
                .filter(facet => facet.path !== tokyoEnglish.path)
                .map(facet => facet.path)
                .sort()
        )
        expect(related.nearbySame.map(link => link.path)).to.include('/osaka/english-speaking')
    })

    it('links the same language with another specialty here and the same pair elsewhere (#366)', () => {
        const { byPrefecture: combos } = buildFacetIndex([
            facility('t1', 'Tokyo', 'Minato', [
                ...threeOf('ten', [Specialty.Dentistry], [Locale.EnUs]),
                ...threeOf('tps', [Specialty.Psychiatry], [Locale.EnUs]),
                ...threeOf('tzh', [Specialty.Psychiatry], [Locale.ZhCn])
            ]),
            facility('o1', 'Osaka', 'Kita', threeOf('oen', [Specialty.Dentistry], [Locale.EnUs]))
        ])
        const current = combos.tokyo!.combinations.find(facet => facet.path === '/tokyo/english-speaking/dentistry')!
        const related = relatedFacetLinks(current, combos)

        expect(related.samePlace.map(link => link.path)).to.deep.equal(['/tokyo/english-speaking/psychiatry'])
        expect(related.nearbySame.map(link => link.path)).to.deep.equal(['/osaka/english-speaking/dentistry'])
    })

    it('links the other gender here and the same gender elsewhere (#344)', () => {
        const women = (prefix: string) => threeOf(prefix, [Specialty.Psychiatry], [Locale.JaJp])
            .map(row => ({ ...row, gender: Gender.Female }))
        const men = (prefix: string) => threeOf(prefix, [Specialty.Psychiatry], [Locale.JaJp])
            .map(row => ({ ...row, gender: Gender.Male }))
        const index = buildFacetIndex([
            facility('tokyo-team', 'Tokyo', 'Minato', [...women('tw'), ...men('tm')]),
            facility('osaka-team', 'Osaka', 'Kita', women('ow'))
        ])
        const tokyoWomen = index.byPrefecture.tokyo!.genders.find(facet => facet.gender === 'female')!

        const related = relatedFacetLinks(tokyoWomen, index.byPrefecture)

        expect(related.samePlace.map(link => link.path)).to.deep.equal(['/tokyo/male-doctors'])
        expect(related.nearbySame.map(link => link.path)).to.deep.equal(['/osaka/female-doctors'])
    })

    it('caps each group at RELATED_LINK_LIMIT', () => {
        const extras: FacetIndexByPrefecture = {
            tokyo: {
                specialties: [
                    tokyoDentistry,
                    ...Array.from({ length: RELATED_LINK_LIMIT + 1 }, (_, index) => ({
                        ...tokyoDentistry,
                        path: `/tokyo/extra-${index}`,
                        slug: `extra-${index}`,
                        specialty: Specialty.InternalMedicine,
                        label: `Extra ${String(index).padStart(2, '0')}`
                    }))
                ],
                languages: []
            }
        }

        const related = relatedFacetLinks(tokyoDentistry, extras)
        expect(related.samePlace).to.have.length(RELATED_LINK_LIMIT)
    })
})

describe('professionalFacetLinks', () => {
    const tokyoFacility = facility(
        'tokyo-dent',
        'Tokyo',
        'Shibuya',
        threeOf('td', [Specialty.Dentistry], [Locale.EnUs])
    )
    const osakaFacility = facility('osaka-thin', 'Osaka', 'Namba', [
        professional('o1', [Specialty.Dentistry], [Locale.EnUs]),
        professional('o2', [Specialty.Dentistry], [Locale.EnUs])
    ])
    const { byPrefecture } = buildFacetIndex([tokyoFacility, osakaFacility])

    it('links only combinations that cleared the facet threshold', () => {
        const links = professionalFacetLinks(
            { specialties: [Specialty.Dentistry], spokenLanguages: [Locale.EnUs] },
            [tokyoFacility, osakaFacility],
            byPrefecture
        )

        expect(links.map(link => link.path)).to.deep.equal([
            '/tokyo/dentistry',
            '/tokyo/english-speaking'
        ])
        expect(links.every(link => link.kind === 'specialty' || link.kind === 'language')).to.equal(true)
    })

    it('returns nothing when the professional has no matching facet pages', () => {
        const links = professionalFacetLinks(
            { specialties: [Specialty.Psychiatry], spokenLanguages: [Locale.JaJp] },
            [tokyoFacility],
            byPrefecture
        )
        expect(links).to.deep.equal([])
    })
})

describe('facilityFacetLinks', () => {
    it('aggregates staff specialties and languages into thresholded facet chips', () => {
        const tokyoFacility = facility(
            'tokyo-dent',
            'Tokyo',
            'Shibuya',
            threeOf('td', [Specialty.Dentistry], [Locale.EnUs])
        )
        const { byPrefecture } = buildFacetIndex([tokyoFacility])

        expect(facilityFacetLinks(tokyoFacility, byPrefecture).map(link => link.path)).to.deep.equal([
            '/tokyo/dentistry',
            '/tokyo/english-speaking'
        ])
        expect(facilityFacetLinks({
            contact: tokyoFacility.contact,
            healthcareProfessionals: []
        }, byPrefecture)).to.deep.equal([])
    })

    it('links the language pages the clinic itself supports', () => {
        const clinic = (id: string) => ({ ...facility(id, 'Osaka', 'Kita', []), supportedLanguages: [Locale.ZhCn] })
        const first = clinic('o1')
        const { byPrefecture } = buildFacetIndex([first, clinic('o2'), clinic('o3')])

        expect(facilityFacetLinks(first, byPrefecture).map(link => link.path))
            .to.deep.equal(['/osaka/chinese-cn-speaking'])
    })
})

describe('combinationFacetLinks (#367)', () => {
    const { byPrefecture } = buildFacetIndex([
        facility('t1', 'Tokyo', 'Minato', [
            ...threeOf('ten', [Specialty.Dentistry], [Locale.EnUs]),
            professional('ten-4', [Specialty.Dentistry], [Locale.EnUs]),
            ...threeOf('tps', [Specialty.Psychiatry], [Locale.EnUs]),
            ...threeOf('tko', [Specialty.Dentistry], [Locale.KoKr]),
            // Two French dentists: no page, so no link.
            professional('tfr-1', [Specialty.Dentistry], [Locale.FrFr]),
            professional('tfr-2', [Specialty.Dentistry], [Locale.FrFr])
        ])
    ])

    it('lists every generated pair in a prefecture, busiest first', () => {
        expect(combinationFacetLinks(byPrefecture.tokyo).map(link => link.path)).to.deep.equal([
            '/tokyo/english-speaking/dentistry',
            '/tokyo/english-speaking/psychiatry',
            '/tokyo/korean-speaking/dentistry'
        ])
    })

    it('narrows to one language for a language page and one specialty for a specialty page', () => {
        expect(combinationFacetLinks(byPrefecture.tokyo, { locale: Locale.EnUs }).map(link => link.path))
            .to.deep.equal(['/tokyo/english-speaking/dentistry', '/tokyo/english-speaking/psychiatry'])
        expect(combinationFacetLinks(byPrefecture.tokyo, { specialty: Specialty.Dentistry }).map(link => link.path))
            .to.deep.equal(['/tokyo/english-speaking/dentistry', '/tokyo/korean-speaking/dentistry'])
    })
})
