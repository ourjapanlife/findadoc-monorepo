/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    INDEXABLE_FACET_MIN_RESULTS,
    genderFacetPathFromSlugs,
    genderFromFacetSlug,
    isFacetSecondSegment,
    languageFacetPathFromSlugs,
    languageFacetSlug,
    languageFromFacetSlug,
    languageSpecialtyFacetPathFromSlugs,
    parseLanguageSpecialtySegments,
    parsePrefectureSecondSegment,
    specialtyFacetDisplayName,
    specialtyFacetPathFromSlugs,
    specialtyFacetSlug,
    specialtyFromFacetSlug
} from '@/utils/facetPath'
import { Locale, Specialty } from '@findadoc/graphql'

describe('facet slugs', () => {
    it('round-trips every specialty enum value', () => {
        for (const specialty of Object.values(Specialty)) {
            const slug = specialtyFacetSlug(specialty)
            expect(slug, specialty).to.be.a('string')
            expect(specialtyFromFacetSlug(slug!)).to.equal(specialty)
        }
    })

    it('uses english-speaking for en_US and keeps Chinese locales distinct', () => {
        expect(languageFacetSlug(Locale.EnUs)).to.equal('english-speaking')
        expect(languageFromFacetSlug('english-speaking')).to.equal(Locale.EnUs)
        expect(languageFacetSlug(Locale.ZhCn)).to.not.equal(languageFacetSlug(Locale.ZhTw))
        expect(languageFromFacetSlug(languageFacetSlug(Locale.ZhCn)!)).to.equal(Locale.ZhCn)
        expect(languageFromFacetSlug(languageFacetSlug(Locale.ZhTw)!)).to.equal(Locale.ZhTw)
        expect(languageFacetSlug(Locale.Und)).to.equal(undefined)
    })

    it('parses the second segment as language, then specialty, then city', () => {
        expect(parsePrefectureSecondSegment('english-speaking')).to.deep.equal({
            kind: 'language',
            locale: Locale.EnUs,
            slug: 'english-speaking'
        })
        expect(parsePrefectureSecondSegment('dentistry')).to.deep.include({
            kind: 'specialty',
            specialty: Specialty.Dentistry
        })
        expect(parsePrefectureSecondSegment('shibuya')).to.deep.equal({
            kind: 'city',
            slug: 'shibuya'
        })
        expect(isFacetSecondSegment('dentistry')).to.equal(true)
        expect(isFacetSecondSegment('english-speaking')).to.equal(true)
        expect(isFacetSecondSegment('shibuya')).to.equal(false)
    })

    it('names doctors by gender, and no other word, as a facet (#344)', () => {
        expect(parsePrefectureSecondSegment('female-doctors')).to.deep.equal({
            kind: 'gender',
            gender: 'female',
            slug: 'female-doctors'
        })
        expect(genderFromFacetSlug('male-doctors')).to.equal('male')
        expect(genderFromFacetSlug('unknown-doctors')).to.equal(undefined)
        expect(isFacetSecondSegment('female-doctors')).to.equal(true)
        expect(genderFacetPathFromSlugs('tokyo', 'female')).to.equal('/tokyo/female-doctors')
        expect(genderFacetPathFromSlugs('search', 'female')).to.equal(undefined)
    })

    it('builds prefecture facet paths and skips reserved prefectures', () => {
        expect(specialtyFacetPathFromSlugs('tokyo', Specialty.Dentistry)).to.equal('/tokyo/dentistry')
        expect(languageFacetPathFromSlugs('tokyo', Locale.EnUs)).to.equal('/tokyo/english-speaking')
        expect(specialtyFacetPathFromSlugs('search', Specialty.Dentistry)).to.equal(undefined)
        expect(INDEXABLE_FACET_MIN_RESULTS).to.equal(3)
    })

    it('nests a specialty under a language, except Japanese (#366)', () => {
        expect(languageSpecialtyFacetPathFromSlugs('tokyo', Locale.EnUs, Specialty.Dentistry))
            .to.equal('/tokyo/english-speaking/dentistry')
        expect(languageSpecialtyFacetPathFromSlugs('tokyo', Locale.JaJp, Specialty.Dentistry)).to.equal(undefined)
        expect(languageSpecialtyFacetPathFromSlugs('search', Locale.EnUs, Specialty.Dentistry)).to.equal(undefined)
        expect(parseLanguageSpecialtySegments('english-speaking', 'dentistry'))
            .to.deep.equal({ locale: Locale.EnUs, specialty: Specialty.Dentistry })
        expect(parseLanguageSpecialtySegments('dentistry', 'english-speaking')).to.equal(undefined)
        expect(parseLanguageSpecialtySegments('japanese-speaking', 'dentistry')).to.equal(undefined)
    })
})

describe('specialtyFacetDisplayName', () => {
    it('writes a specialty as a title, with joining words in lower case', () => {
        expect(specialtyFacetDisplayName(Specialty.Dentistry)).to.equal('Dentistry')
        expect(specialtyFacetDisplayName(Specialty.AllergyAndImmunology)).to.equal('Allergy and Immunology')
        expect(specialtyFacetDisplayName(Specialty.PhysicalMedicineAndRehabilitation))
            .to.equal('Physical Medicine and Rehabilitation')
    })
})
