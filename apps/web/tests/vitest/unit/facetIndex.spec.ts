/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    attachProfessionalsToFacilities,
    buildFacetIndex,
    facetPathsFromFacilities,
    facetSitemapUrls
} from '@/utils/facetIndex'
import { Gender, Locale, Specialty } from '@findadoc/graphql'

function professional(
    id: string,
    specialties: Specialty[],
    languages: Locale[],
    updatedDate = '2026-08-01T00:00:00.000Z'
) {
    return {
        id,
        specialties,
        spokenLanguages: languages,
        updatedDate
    }
}

function facility(
    id: string,
    prefectureEn: string,
    cityEn: string,
    professionals: ReturnType<typeof professional>[],
    updatedDate = '2026-08-01T00:00:00.000Z'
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
        updatedDate
    }
}

describe('buildFacetIndex', () => {
    it('indexes prefecture × specialty and prefecture × language only at 3 professionals', () => {
        const facilities = [
            facility('f1', 'Tokyo', 'Shibuya', [
                professional('p1', [Specialty.Dentistry], [Locale.EnUs]),
                professional('p2', [Specialty.Dentistry], [Locale.EnUs])
            ]),
            facility('f2', 'Tokyo', 'Shibuya', [
                professional('p3', [Specialty.Dentistry], [Locale.JaJp])
            ]),
            facility('f3', 'Tokyo', 'Nakano', [
                professional('p4', [Specialty.Psychiatry], [Locale.EnUs])
            ])
        ]

        const { facets, byPrefecture } = buildFacetIndex(facilities)

        expect(facets.map(facet => facet.path).sort()).to.deep.equal([
            '/tokyo/dentistry',
            '/tokyo/english-speaking'
        ])
        expect(byPrefecture.tokyo?.specialties.map(facet => facet.professionalCount)).to.deep.equal([3])
        expect(byPrefecture.tokyo?.languages.map(facet => facet.path)).to.deep.equal([
            '/tokyo/english-speaking'
        ])
        expect(facetPathsFromFacilities(facilities)).to.include('/tokyo/dentistry')
        expect(facetSitemapUrls(facilities).map(url => url.loc).sort()).to.deep.equal([
            '/tokyo/dentistry',
            '/tokyo/english-speaking'
        ])
    })

    it('labels each facet from its own clinics, not from a facet created alongside it', () => {
        const withPrefectureJa = (clinic: ReturnType<typeof facility>, prefectureJa: string) => ({
            ...clinic,
            contact: { address: { ...clinic.contact.address, prefectureJa } }
        })
        const facilities = [
            withPrefectureJa(facility('f1', 'Tokyo', 'Minato', [
                professional('d1', [Specialty.Dentistry], [Locale.EnUs]),
                professional('s1', [Specialty.Psychiatry], [Locale.EnUs])
            ]), '東京都'),
            withPrefectureJa(facility('f2', 'Tokyo', 'Minato', [
                professional('d2', [Specialty.Dentistry], [Locale.EnUs])
            ]), '東京都'),
            withPrefectureJa(facility('f3', 'Tokyo', 'Minato', [
                professional('d3', [Specialty.Dentistry], [Locale.EnUs])
            ]), '東京都'),
            // Psychiatry-only clinics, enough to outvote dentistry's label if the two facets shared one list.
            ...Array.from({ length: 12 }, (_, index) => withPrefectureJa(facility(`s${index}`, 'Tokyo', 'Shibuya', [
                professional(`s-${index}`, [Specialty.Psychiatry], [Locale.FrFr])
            ]), '東京'))
        ]

        const { byPrefecture } = buildFacetIndex(facilities)
        const dentistry = byPrefecture.tokyo?.specialties.find(facet => facet.specialty === Specialty.Dentistry)

        expect(dentistry?.prefectureJa).to.equal('東京都')
    })

    it('does not emit a page for two matching professionals', () => {
        const { facets } = buildFacetIndex([
            facility('f1', 'Osaka', 'Namba', [
                professional('p1', [Specialty.Dentistry], [Locale.EnUs]),
                professional('p2', [Specialty.Dentistry], [Locale.EnUs])
            ])
        ])
        expect(facets).to.deep.equal([])
    })

    it('excludes online facilities so they do not create /japan facets', () => {
        const online = {
            ...facility('online-1', '', '', [
                professional('p1', [Specialty.Dentistry], [Locale.EnUs]),
                professional('p2', [Specialty.Dentistry], [Locale.EnUs]),
                professional('p3', [Specialty.Dentistry], [Locale.EnUs])
            ]),
            online: true
        }
        const { facets } = buildFacetIndex([online])
        expect(facets).to.deep.equal([])
        expect(facetPathsFromFacilities([online])).to.deep.equal([])
    })

    it('lists a clinic on a language page by its own languages, with no doctor beside it', () => {
        const interpreters = {
            ...facility('f3', 'Osaka', 'Kita', [professional('p3', [Specialty.InternalMedicine], [Locale.JaJp])]),
            supportedLanguages: [Locale.JaJp, Locale.ZhCn]
        }
        const { facets } = buildFacetIndex([
            facility('f1', 'Osaka', 'Kita', [professional('p1', [Specialty.Dentistry], [Locale.ZhCn])]),
            facility('f2', 'Osaka', 'Kita', [professional('p2', [Specialty.Dentistry], [Locale.ZhCn])]),
            interpreters
        ])

        const chinese = facets.find(facet => facet.path === '/osaka/chinese-cn-speaking')
        // Two doctors and one clinic make the three results a page needs.
        expect(chinese?.professionalCount).to.equal(2)
        expect(chinese?.facilities.map(listed => listed.id)).to.have.members(['f1', 'f2', 'f3'])
        // The clinic's Japanese-speaking doctor does not speak Chinese, so the card names nobody.
        expect(chinese?.facilities.find(listed => listed.id === 'f3')?.healthcareProfessionals).to.deep.equal([])
    })

    it('makes a language page from clinics alone when three support the language', () => {
        const clinic = (id: string) => ({ ...facility(id, 'Osaka', 'Kita', []), supportedLanguages: [Locale.ZhCn] })

        expect(facetPathsFromFacilities([clinic('f1'), clinic('f2')])).to.deep.equal([])
        expect(facetPathsFromFacilities([clinic('f1'), clinic('f2'), clinic('f3')]))
            .to.deep.equal(['/osaka/chinese-cn-speaking'])
    })

    it('leaves a clinic language off a language × specialty page', () => {
        const dentists = [
            professional('p1', [Specialty.Dentistry], [Locale.JaJp]),
            professional('p2', [Specialty.Dentistry], [Locale.JaJp]),
            professional('p3', [Specialty.Dentistry], [Locale.JaJp])
        ]
        const paths = facetPathsFromFacilities([
            { ...facility('f1', 'Osaka', 'Kita', dentists), supportedLanguages: [Locale.ZhCn] }
        ])

        // The same doctor must speak the language and practise the specialty.
        expect(paths).not.to.include('/osaka/chinese-cn-speaking/dentistry')
    })

    it('counts a professional once even when they appear on two facilities', () => {
        const dentist = professional('p-same', [Specialty.Psychiatry], [Locale.EnUs])
        const { facets } = buildFacetIndex([
            facility('f1', 'Tokyo', 'Shibuya', [dentist, professional('p2', [Specialty.Psychiatry], [])]),
            facility('f2', 'Tokyo', 'Nakano', [dentist, professional('p3', [Specialty.Psychiatry], [])])
        ])

        expect(facets.find(facet => facet.path === '/tokyo/psychiatry')?.professionalCount).to.equal(3)
    })

    it('joins professionals onto sitemap facility rows by facilityIds', () => {
        const attached = attachProfessionalsToFacilities(
            [{
                id: 'f1',
                contact: { address: { prefectureEn: 'Tokyo', cityEn: 'Shibuya' } }
            }],
            [
                { id: 'p1', facilityIds: ['f1'], specialties: [Specialty.Dentistry], spokenLanguages: [Locale.EnUs] },
                { id: 'p2', facilityIds: ['f1'], specialties: [Specialty.Dentistry], spokenLanguages: [Locale.EnUs] },
                { id: 'p3', facilityIds: ['f1'], specialties: [Specialty.Dentistry], spokenLanguages: [Locale.EnUs] }
            ]
        )

        expect(buildFacetIndex(attached).facets.map(facet => facet.path)).to.deep.equal([
            '/tokyo/dentistry',
            '/tokyo/english-speaking/dentistry',
            '/tokyo/english-speaking'
        ])
    })

    describe('language × specialty (#366)', () => {
        it('needs three professionals who each speak the language and practise the specialty', () => {
            const { byPrefecture } = buildFacetIndex([
                facility('f1', 'Tokyo', 'Minato', [
                    professional('p1', [Specialty.Dentistry], [Locale.EnUs, Locale.JaJp]),
                    professional('p2', [Specialty.Dentistry], [Locale.EnUs, Locale.JaJp])
                ]),
                facility('f2', 'Tokyo', 'Shibuya', [
                    professional('p3', [Specialty.Dentistry], [Locale.EnUs, Locale.JaJp]),
                    // English and dentistry, but not the same professional: no match.
                    professional('p4', [Specialty.Dentistry], [Locale.JaJp]),
                    professional('p5', [Specialty.Psychiatry], [Locale.EnUs])
                ])
            ])

            const combinations = byPrefecture.tokyo?.combinations ?? []
            expect(combinations.map(facet => facet.path)).to.deep.equal(['/tokyo/english-speaking/dentistry'])
            expect(combinations[0]?.slug).to.equal('english-speaking/dentistry')
            expect(combinations[0]?.professionalCount).to.equal(3)
            expect(combinations[0]?.facilities.map(row => row.healthcareProfessionals.length)).to.deep.equal([2, 1])
        })

        it('makes no Japanese-language combination', () => {
            const { facets } = buildFacetIndex([
                facility('f1', 'Osaka', 'Kita', [
                    professional('p1', [Specialty.Dentistry], [Locale.JaJp]),
                    professional('p2', [Specialty.Dentistry], [Locale.JaJp]),
                    professional('p3', [Specialty.Dentistry], [Locale.JaJp])
                ])
            ])

            expect(facets.filter(facet => facet.kind === 'languageSpecialty')).to.deep.equal([])
        })
    })

    describe('doctors by gender (#344)', () => {
        function withGender(id: string, gender: Gender) {
            return { ...professional(id, [Specialty.InternalMedicine], [Locale.JaJp]), gender }
        }

        it('counts only a gender on record, and needs three in one prefecture', () => {
            const { facets, byPrefecture } = buildFacetIndex([
                facility('f1', 'Tokyo', 'Minato', [withGender('w1', Gender.Female), withGender('w2', Gender.Female)]),
                facility('f2', 'Tokyo', 'Shibuya', [
                    withGender('w3', Gender.Female),
                    withGender('m1', Gender.Male),
                    withGender('u1', Gender.Unknown),
                    withGender('u2', Gender.Unspecified)
                ]),
                facility('f3', 'Osaka', 'Kita', [withGender('m2', Gender.Male), withGender('m3', Gender.Male)])
            ])

            const genderPaths = facets.filter(facet => facet.kind === 'gender').map(facet => facet.path)
            expect(genderPaths).to.deep.equal(['/tokyo/female-doctors'])
            expect(byPrefecture.tokyo?.genders.map(facet => facet.professionalCount)).to.deep.equal([3])
            expect(byPrefecture.tokyo?.genders[0]?.label).to.equal('Female Doctors')
            // Each clinic on the page carries only its doctors who match.
            expect(byPrefecture.tokyo?.genders[0]?.facilities.map(row => row.healthcareProfessionals.length))
                .to.deep.equal([2, 1])
        })

        it('lists female before male in a prefecture', () => {
            const { byPrefecture } = buildFacetIndex([
                facility('f1', 'Tokyo', 'Minato', [
                    withGender('m1', Gender.Male),
                    withGender('m2', Gender.Male),
                    withGender('m3', Gender.Male),
                    withGender('w1', Gender.Female),
                    withGender('w2', Gender.Female),
                    withGender('w3', Gender.Female)
                ])
            ])

            expect(byPrefecture.tokyo?.genders.map(facet => facet.slug)).to.deep.equal(['female-doctors', 'male-doctors'])
        })
    })
})
