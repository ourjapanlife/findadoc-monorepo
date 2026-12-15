/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { createPinia, setActivePinia } from 'pinia'
import { RelationshipAction } from '@findadoc/graphql'
import {
    createFacilityInputFromFields,
    emptyFacilitySectionFields,
    useFacilitiesStore
} from '~/stores/facilitiesStore'

function physicalClinic() {
    return {
        ...emptyFacilitySectionFields(),
        nameEn: 'Example Clinic',
        nameJa: '例クリニック',
        phone: '03-0000-0000',
        googlemapsURL: 'https://maps.app.goo.gl/example',
        postalCode: '105-0011',
        prefectureEn: 'Tokyo',
        prefectureJa: '東京都',
        cityId: 'city-minato',
        cityEn: 'Minato',
        cityJa: '港区',
        addressLine1En: '1-2-3 Shibakoen',
        addressLine1Ja: '芝公園1-2-3',
        mapLatitude: '35.65',
        mapLongitude: '139.75',
        healthProfessionalsRelations: [
            { otherEntityId: 'hp-1', action: RelationshipAction.Create },
            { otherEntityId: 'hp-2', action: RelationshipAction.Create }
        ]
    }
}

describe('createFacilityInputFromFields', () => {
    it('sends the address, pin, city, and the professionals the moderator added', () => {
        const input = createFacilityInputFromFields(physicalClinic())

        expect(input.contact.address?.prefectureJa).to.equal('東京都')
        expect(input.contact.googleMapsUrl).to.equal('https://maps.app.goo.gl/example')
        expect(input.cityId).to.equal('city-minato')
        expect(input.mapLatitude).to.equal(35.65)
        expect(input.healthcareProfessionalIds).to.deep.equal(['hp-1', 'hp-2'])
        expect(input.online).to.equal(undefined)
        expect(input.japaneseInsurance).to.equal(undefined)
    })

    it('sends an online clinic with no address, pin, or city', () => {
        const input = createFacilityInputFromFields({ ...physicalClinic(), online: true })

        expect(input.online).to.equal(true)
        expect(input.contact.address).to.equal(undefined)
        expect(input.contact.googleMapsUrl).to.equal(undefined)
        expect(input.cityId).to.equal(undefined)
        expect(input.mapLatitude).to.equal(undefined)
    })
})

describe('create facility form', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('holds the same fields as the edit form and resets to empty', () => {
        const store = useFacilitiesStore()
        Object.assign(store.createFacilityFields, physicalClinic())

        store.resetCreateFacilityFields()

        expect({ ...store.createFacilityFields }).to.deep.equal(emptyFacilitySectionFields())
    })
})
