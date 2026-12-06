/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { Locale } from '@findadoc/graphql'
import {
    featureIdToPlaceId,
    parseMapsPlace,
    placeLabelFromMapsUrl,
    validateGoogleMapsUrlInput,
    previewProfessionalName,
    submittedProfessionalName,
    validateSubmittedSpokenLanguages,
    validateUserSubmittedFirstName,
    validateUserSubmittedLastName
} from '@/utils/formValidations'
import { namesFromSubmittedName } from '@/utils/professionalNames'

describe('submit form doctor name', () => {
    it('refuses digits and symbols in either name part, as the API does', () => {
        for (const validate of [validateUserSubmittedLastName, validateUserSubmittedFirstName]) {
            expect(validate('Tanaka3')).to.equal(false)
            expect(validate('田中#')).to.equal(false)
            expect(validate('Tanaka')).to.equal(true)
            expect(validate('田中')).to.equal(true)
            expect(validate("O'Brien-Smith")).to.equal(true)
        }
    })

    it('requires both name parts', () => {
        expect(validateUserSubmittedLastName('  ')).to.equal(false)
        expect(validateUserSubmittedFirstName('')).to.equal(false)
    })

    it('puts a Japanese-script name family name first and a romaji name given name first', () => {
        expect(submittedProfessionalName(' Taro ', 'Tanaka ')).to.equal('Taro Tanaka')
        expect(submittedProfessionalName('太郎', '田中')).to.equal('田中 太郎')
    })

    it('previews the name in the page\'s order, family name first on a Japanese page', () => {
        expect(previewProfessionalName('Taro', 'Tanaka', true)).to.equal('Tanaka Taro')
        expect(previewProfessionalName('Taro', 'Tanaka', false)).to.equal('Taro Tanaka')
        expect(submittedProfessionalName('Taro', 'Tanaka')).to.equal('Taro Tanaka')
    })

    it('sends names in the order the moderation form reads them', () => {
        expect(namesFromSubmittedName(submittedProfessionalName('Taro', 'Tanaka').split(' ')))
            .to.deep.equal([{ firstName: 'Taro', lastName: 'Tanaka', locale: Locale.EnUs }])
        expect(namesFromSubmittedName(submittedProfessionalName('太郎', '田中').split(' ')))
            .to.deep.equal([{ firstName: '太郎', lastName: '田中', locale: Locale.JaJp }])
    })
})

describe('submit form languages and maps preview', () => {
    it('requires a language besides Japanese', () => {
        expect(validateSubmittedSpokenLanguages([])).to.equal(false)
        expect(validateSubmittedSpokenLanguages([Locale.JaJp])).to.equal(false)
        expect(validateSubmittedSpokenLanguages([Locale.EnUs])).to.equal(true)
        expect(validateSubmittedSpokenLanguages([Locale.JaJp, Locale.EnUs, Locale.KoKr])).to.equal(true)
    })

    it('reads a place name from a maps place URL and ignores other links', () => {
        expect(placeLabelFromMapsUrl('https://www.google.com/maps/place/Shibuya+Clinic/@35,139,17z'))
            .to.equal('Shibuya Clinic')
        expect(placeLabelFromMapsUrl('https://maps.app.goo.gl/abc123XYZ')).to.equal(null)
        expect(placeLabelFromMapsUrl('https://example.com/place/Clinic')).to.equal(null)
    })

    it('reads the clinic name and the precise map pin from a Maps URL', () => {
        const place = parseMapsPlace(
            'https://www.google.com/maps/place/Tachikawa+Central+Hospital/@35.728,139.408,17z/data=!3d35.72812!4d139.40845'
        )

        expect(place?.name).to.equal('Tachikawa Central Hospital')
        expect(place?.latitude).to.equal(35.72812)
        expect(place?.longitude).to.equal(139.40845)
    })

    it('reads a search name and a query pin', () => {
        expect(parseMapsPlace('https://www.google.com/maps/search/Shibuya+Clinic/@35.66,139.70,15z')?.name)
            .to.equal('Shibuya Clinic')
        expect(parseMapsPlace('https://maps.google.com/?q=35.6595,139.7004')).to.deep.equal({
            name: null,
            latitude: 35.6595,
            longitude: 139.7004,
            placeId: null,
            address: null,
            category: null
        })
    })

    it('reads a Google place id and the hex feature id used by an iPhone link', () => {
        const withPlaceId = 'https://www.google.com/maps/place/Clinic/@35.66,139.70,17z/data=!1sChIJshibuyaClinic!8m2'
        expect(parseMapsPlace(withPlaceId)?.placeId).to.equal('ChIJshibuyaClinic')
        expect(parseMapsPlace('https://www.google.com/maps?query_place_id=ChIJfromQuery12')?.placeId)
            .to.equal('ChIJfromQuery12')
        expect(parseMapsPlace(
            'https://www.google.com/maps/place/Clinic/@35.66,139.70,17z/data=!1s0x60188b563f2b1c19'
        )?.placeId).to.equal(null)
        expect(featureIdToPlaceId('0x6b12ae37b47f5b37', '0x8eaddfcd1b32ca52'))
            .to.equal('ChIJN1t_tDeuEmsRUsoyG83frY4')

        const iphone = 'https://maps.google.com?q=A-ONE%20Dental&ftid=0x6b12ae37b47f5b37:0x8eaddfcd1b32ca52&g_st=ic'
        expect(validateGoogleMapsUrlInput(iphone)).to.equal(true)
        expect(parseMapsPlace(iphone)?.placeId).to.equal('ChIJN1t_tDeuEmsRUsoyG83frY4')
        expect(parseMapsPlace(iphone)?.name).to.equal('A-ONE Dental')

        const tokyoStation = 'https://www.google.com/maps/place/Tokyo+Station+International+Clinic/@35.6791006,139.767714,17z/data=!3m1!4b1!4m6!3m5!1s0x60188bf5d2aa2fe7:0xe80be270a19ad1f8!8m2!3d35.6791006!4d139.767714!16s%2Fg%2F11l6yc1_d0?entry=ttu'
        const parsed = parseMapsPlace(tokyoStation)
        expect(parsed?.name).to.equal('Tokyo Station International Clinic')
        expect(parsed?.latitude).to.equal(35.6791006)
        expect(parsed?.longitude).to.equal(139.767714)
        expect(parsed?.placeId).to.equal(featureIdToPlaceId('0x60188bf5d2aa2fe7', '0xe80be270a19ad1f8'))
        expect(parsed?.address).to.equal(null)
    })
})
