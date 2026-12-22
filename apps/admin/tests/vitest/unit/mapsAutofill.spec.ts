/// <reference types="vitest/globals" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { expect } from 'chai'
import {
    fillEmptyFacilityFields,
    mapsFilledFields,
    mapsFilledFieldsUnchanged,
    officialCityPatch,
    streetOnly,
    withoutCity,
    withoutFilledFields,
    type FacilityMapsFillTarget
} from '~/utils/mapsAutofill'
import type { CityOption } from '@findadoc/web-base/utils/cityOptions'
import {
    provideModerationFormEditing,
    useModerationFormEditing
} from '~/composables/useModerationFormMode'

function emptyFacility(overrides: Partial<FacilityMapsFillTarget> = {}): FacilityMapsFillTarget {
    return {
        nameEn: '',
        nameJa: '',
        postalCode: '',
        prefectureEn: '',
        prefectureJa: '',
        cityId: '',
        cityEn: '',
        cityJa: '',
        addressLine1En: '',
        addressLine1Ja: '',
        mapLatitude: '',
        mapLongitude: '',
        ...overrides
    }
}

const emptySource = {
    nameEn: null,
    nameJa: null,
    postalCode: null,
    prefectureEn: null,
    prefectureJa: null,
    cityEn: null,
    cityJa: null,
    streetEn: null,
    streetJa: null,
    latitude: null,
    longitude: null
}

describe('fillEmptyFacilityFields', () => {
    it('fills empty names, postal code, prefecture, city, street, and the pin', () => {
        const patch = fillEmptyFacilityFields(emptyFacility(), {
            ...emptySource,
            nameEn: 'A-ONE Dental Clinic',
            nameJa: 'A-ONE歯科クリニック',
            postalCode: '〒164-0002',
            prefectureEn: 'Tokyo',
            prefectureJa: '東京都',
            cityEn: 'Nakano City',
            cityJa: '中野区',
            streetEn: '1-2-3 Nakano',
            streetJa: '中野1-2-3',
            latitude: 35.7140477,
            longitude: 139.6668954
        })

        expect(patch).to.deep.equal({
            nameEn: 'A-ONE Dental Clinic',
            nameJa: 'A-ONE歯科クリニック',
            postalCode: '164-0002',
            prefectureEn: 'Tokyo',
            prefectureJa: '東京都',
            cityEn: 'Nakano City',
            cityJa: '中野区',
            addressLine1En: '1-2-3 Nakano',
            addressLine1Ja: '中野1-2-3',
            mapLatitude: '35.7140477',
            mapLongitude: '139.6668954'
        })
    })

    it('copies a Places pin when the Maps URL has no coordinates', () => {
        const patch = fillEmptyFacilityFields(emptyFacility(), {
            ...emptySource,
            latitude: 35.68,
            longitude: 139.76
        })

        expect(patch).to.deep.equal({
            mapLatitude: '35.68',
            mapLongitude: '139.76'
        })
    })

    it('puts a Japanese Maps name into the Japanese field when the English preview is the same string', () => {
        const patch = fillEmptyFacilityFields(emptyFacility(), {
            ...emptySource,
            nameEn: '中野クリニック'
        })

        expect(patch).to.deep.equal({ nameJa: '中野クリニック' })
    })

    it('leaves fields the moderator already filled', () => {
        const patch = fillEmptyFacilityFields(emptyFacility({
            nameEn: 'Kept Clinic',
            cityJa: '千代田区',
            mapLatitude: '35.1',
            mapLongitude: ''
        }), {
            ...emptySource,
            nameEn: 'Other Clinic',
            nameJa: '別のクリニック',
            postalCode: '100-0001',
            prefectureJa: '東京都',
            cityEn: 'Nakano',
            cityJa: '中野区',
            streetJa: '中野1-1',
            latitude: 35.7,
            longitude: 139.7
        })

        expect(patch.nameEn).to.equal(undefined)
        expect(patch.nameJa).to.equal('別のクリニック')
        expect(patch.cityEn).to.equal(undefined)
        expect(patch.cityJa).to.equal(undefined)
        expect(patch.postalCode).to.equal('100-0001')
        expect(patch.mapLatitude).to.equal(undefined)
        expect(patch.mapLongitude).to.equal(undefined)
    })

    it('ignores a 0,0 pin', () => {
        const patch = fillEmptyFacilityFields(emptyFacility(), {
            ...emptySource,
            latitude: 0,
            longitude: 0
        })

        expect(patch).to.deep.equal({})
    })
})

describe('streetOnly', () => {
    it('strips the city, prefecture, postal code, and country from an English line', () => {
        expect(streetOnly('1-2-3 Shibakoen, Minato City, Tokyo 105-0011, Japan', ['Minato City', 'Tokyo']))
            .to.equal('1-2-3 Shibakoen')
    })

    it('keeps a town that shares the city name', () => {
        expect(streetOnly('1-2-3 Nakano', ['Nakano', 'Tokyo'])).to.equal('1-2-3 Nakano')
    })

    it('strips the prefecture and city from a Japanese line', () => {
        expect(streetOnly('日本、〒105-0011 東京都港区芝公園1-2-3', ['港区', '東京都'])).to.equal('芝公園1-2-3')
    })

    it('keeps 日本橋 and a building named after Japan', () => {
        expect(streetOnly('中央区日本橋1-1', ['中央区', '東京都'])).to.equal('日本橋1-1')
        expect(streetOnly('Japan Life Building 2F, 1-1 Nihonbashi', ['Tokyo'])).to.equal('Japan Life Building 2F, 1-1 Nihonbashi')
    })

    it('returns null when nothing but place names is left', () => {
        expect(streetOnly('Tokyo, Japan', ['Tokyo'])).to.equal(null)
    })

    it('is used for the address lines Fill from Maps writes', () => {
        const patch = fillEmptyFacilityFields(emptyFacility(), {
            ...emptySource,
            prefectureEn: 'Tokyo',
            prefectureJa: '東京都',
            cityEn: 'Minato City',
            cityJa: '港区',
            streetEn: '1-2-3 Shibakoen, Minato City, Japan',
            streetJa: '東京都港区芝公園1-2-3'
        })

        expect(patch.addressLine1En).to.equal('1-2-3 Shibakoen')
        expect(patch.addressLine1Ja).to.equal('芝公園1-2-3')
    })
})

describe('mapsFilledFields', () => {
    it('names each filled form field once, in form order', () => {
        expect(mapsFilledFields({
            mapLatitude: '35.7',
            mapLongitude: '139.6',
            prefectureEn: 'Tokyo',
            prefectureJa: '東京都',
            cityId: 'city-nakano',
            cityEn: 'Nakano',
            cityJa: '中野区',
            nameJa: '中野クリニック'
        })).to.deep.equal(['nameJa', 'prefecture', 'city', 'pin'])
    })

    it('does not count a city that has no official row', () => {
        expect(mapsFilledFields(withoutCity({ cityEn: 'Somewhere', postalCode: '164-0002' })))
            .to.deep.equal(['postalCode'])
    })
})

describe('mapsFilledFieldsUnchanged', () => {
    it('stops highlighting a field the moderator changed after the fill', () => {
        const filled = { nameEn: 'A-ONE Dental Clinic', postalCode: '164-0002' }
        const current = emptyFacility({ nameEn: 'A-ONE Dental', postalCode: '164-0002' })

        expect(mapsFilledFieldsUnchanged(filled, current)).to.deep.equal(['postalCode'])
    })
})

describe('withoutFilledFields', () => {
    it('drops keys the moderator filled during the city lookup', () => {
        const patch = withoutFilledFields(emptyFacility({
            nameEn: 'Typed Clinic',
            cityJa: '中野区',
            mapLatitude: '35.1'
        }), {
            nameEn: 'A-ONE Dental Clinic',
            nameJa: 'A-ONE歯科クリニック',
            postalCode: '164-0002',
            cityId: 'city-nakano',
            cityEn: 'Nakano',
            cityJa: '中野区',
            mapLatitude: '35.71',
            mapLongitude: '139.66'
        })

        expect(patch).to.deep.equal({
            nameJa: 'A-ONE歯科クリニック',
            postalCode: '164-0002'
        })
    })
})

describe('officialCityPatch', () => {
    const nakano: CityOption = {
        id: 'city-nakano',
        nameEn: 'Nakano',
        nameJa: '中野区',
        slug: 'nakano',
        prefectureEn: 'Tokyo'
    }

    it('uses the official municipality when the Japanese name matches', () => {
        const current = emptyFacility({ prefectureEn: 'Tokyo' })
        const patch = officialCityPatch(current, {
            prefectureEn: 'Tokyo',
            cityEn: 'Nakano City',
            cityJa: '中野区'
        }, [nakano])

        expect(patch.cityId).to.equal('city-nakano')
        expect(patch.cityEn).to.equal('Nakano')
        expect(patch.cityJa).to.equal('中野区')
    })

    it('drops the Places spelling when no official row matches, so the moderator picks the city', () => {
        const patch = officialCityPatch(emptyFacility({ prefectureEn: 'Tokyo' }), {
            postalCode: '164-0002',
            cityEn: 'Somewhere City',
            cityJa: 'どこか'
        }, [nakano])

        expect(patch).to.deep.equal({ postalCode: '164-0002' })
    })
})

describe('moderation form editing', () => {
    it('starts saved forms in preview and leaves create forms editable', () => {
        const Child = defineComponent({
            setup() {
                return { editing: useModerationFormEditing() }
            },
            template: '<span>{{ editing }}</span>'
        })
        const SavedForm = defineComponent({
            components: { Child },
            setup() {
                provideModerationFormEditing(false)
            },
            template: '<Child />'
        })
        const CreateForm = defineComponent({
            components: { Child },
            template: '<Child />'
        })

        expect(mount(SavedForm).text()).to.equal('false')
        expect(mount(CreateForm).text()).to.equal('true')
    })
})

describe('facility list icon', () => {
    it('is a small currentColor mark', () => {
        const iconPath = resolve(process.cwd(), '../../packages/web-base/assets/icons/hospital-facility-icon.svg')
        const svg = readFileSync(iconPath, 'utf8')
        expect(svg).to.include('fill="currentColor"')
        expect(svg).to.include('viewBox="0 0 24 24"')
        expect(svg).to.not.include('469.333')
    })
})
