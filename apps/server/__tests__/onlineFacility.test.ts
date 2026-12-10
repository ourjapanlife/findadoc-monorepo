import { describe, expect, it } from 'vitest'
import { faker, fakerJA } from '@faker-js/faker'
import {
    buildFacilityUpdatePatch,
    contactForStorage,
    contactUpdateForStorage,
    facilityPartialForStorage
} from '../src/services/facilityService.js'
import {
    hasUsableMapPin,
    validateCreateFacilityInput,
    validateUpdateFacilityInput
} from '../src/validation/validateFacility.js'

/** A facility's English and Japanese names. */
const names = () => ({ nameEn: faker.company.name(), nameJa: fakerJA.company.name() })

// The phones here are already in stored (E.164) form, so storage keeps them as written.
const phoneOnlyContact = {
    phone: '+81300000000',
    email: '',
    website: '',
    googleMapsUrl: 'https://maps.google.com/?q=tokyo',
    address: {
        postalCode: '100-0001',
        prefectureEn: 'Tokyo',
        cityEn: 'Chiyoda',
        addressLine1En: '1-1',
        addressLine2En: '',
        prefectureJa: '東京都',
        cityJa: '千代田区',
        addressLine1Ja: '1-1',
        addressLine2Ja: ''
    }
}

describe('online facility updates', () => {
    it('stores the online flag without requiring it on every update', () => {
        expect(buildFacilityUpdatePatch({ online: true }, phoneOnlyContact).online).toBe(true)
        expect(buildFacilityUpdatePatch({ online: false }).online).toBe(false)
        expect(buildFacilityUpdatePatch({})).not.toHaveProperty('online')
    })

    it('clears address, city, and map when a facility becomes online', () => {
        const patch = buildFacilityUpdatePatch({ online: true }, phoneOnlyContact)
        expect(patch.map_latitude).toBeNull()
        expect(patch.map_longitude).toBeNull()
        expect(patch.city_id).toBeNull()
        expect(patch.google_place_id).toBeNull()
        expect(patch.verification_status).toBe('UNVERIFIED_LOCATION')
        expect(patch.contact).toEqual({
            phone: '+81300000000',
            email: '',
            website: '',
            googleMapsUrl: '',
            address: null
        })
    })

    it('keeps the stored address and Maps URL when a contact update omits them', () => {
        const email = faker.internet.exampleEmail()
        const website = faker.internet.url()
        const patch = buildFacilityUpdatePatch(
            { contact: { phone: '03-1111-2222', email, website } },
            phoneOnlyContact
        )
        expect(patch.contact).toEqual({
            phone: '+81311112222',
            email,
            website,
            googleMapsUrl: 'https://maps.google.com/?q=tokyo',
            address: phoneOnlyContact.address
        })
        expect(contactUpdateForStorage(
            { phone: '03-1111-2222' },
            { phone: '+81300000000', googleMapsUrl: '', address: null },
            { clearLocation: false }
        ).address).toBeNull()
    })

    it('stores a null address when online create omits it', () => {
        expect(contactForStorage({ phone: '+81300000000' }, { clearLocation: true })).toEqual({
            phone: '+81300000000',
            email: '',
            website: '',
            googleMapsUrl: '',
            address: null
        })
    })
})

describe('submission facility_partial storage', () => {
    it('normalizes omitted contact location fields before storage', () => {
        const onlineNames = names()
        expect(facilityPartialForStorage(null)).toBeNull()
        expect(facilityPartialForStorage({
            ...onlineNames,
            online: true,
            contact: { phone: '+81300000000' }
        })).toEqual({
            ...onlineNames,
            online: true,
            contact: {
                phone: '+81300000000',
                email: '',
                website: '',
                googleMapsUrl: '',
                address: null
            }
        })
        expect(contactForStorage(
            { phone: '+81300000000' },
            { clearLocation: false }
        )).toEqual({
            phone: '+81300000000',
            email: '',
            website: '',
            googleMapsUrl: '',
            address: {
                postalCode: '',
                prefectureEn: '',
                cityEn: '',
                addressLine1En: '',
                addressLine2En: '',
                prefectureJa: '',
                cityJa: '',
                addressLine1Ja: '',
                addressLine2Ja: ''
            }
        })
        expect(facilityPartialForStorage({
            ...names(),
            contact: {
                phone: '+81300000000',
                googleMapsUrl: 'https://maps.google.com/?q=tokyo',
                address: phoneOnlyContact.address
            },
            mapLatitude: 35.68,
            mapLongitude: 139.76
        })?.contact.googleMapsUrl).toBe('https://maps.google.com/?q=tokyo')
    })
})

describe('map pin requirements', () => {
    it('treats null and 0/0 as unusable pins', () => {
        expect(hasUsableMapPin(null, null)).toBe(false)
        expect(hasUsableMapPin(0, 0)).toBe(false)
        expect(hasUsableMapPin(35.68, 139.76)).toBe(true)
    })

    it('requires Maps URL and map pin when the facility is not online', () => {
        const missingMaps = validateCreateFacilityInput({
            ...names(),
            contact: {
                phone: '+81300000000',
                address: phoneOnlyContact.address
            },
            mapLatitude: 35.68,
            mapLongitude: 139.76
        })
        expect(missingMaps.hasErrors).toBe(true)
        expect(missingMaps.errors?.some(error => error.field === 'contact.googleMapsUrl')).toBe(true)

        const missingPin = validateCreateFacilityInput({
            ...names(),
            contact: phoneOnlyContact,
            mapLatitude: 0,
            mapLongitude: 0
        })
        expect(missingPin.hasErrors).toBe(true)

        const onlineWithoutMaps = validateCreateFacilityInput({
            ...names(),
            online: true,
            contact: { phone: '+81300000000' }
        })
        expect(onlineWithoutMaps.hasErrors).toBe(false)
    })

    it('requires address, Maps URL, and map pin when switching a facility offline', () => {
        const bareOffline = validateUpdateFacilityInput({ online: false })
        expect(bareOffline.hasErrors).toBe(true)
        expect(bareOffline.errors?.some(error => error.field === 'contact.address')).toBe(true)
        expect(bareOffline.errors?.some(error => error.field === 'contact.googleMapsUrl')).toBe(true)
        expect(bareOffline.errors?.some(error => error.field === 'mapLatitude')).toBe(true)

        const completeOffline = validateUpdateFacilityInput({
            online: false,
            contact: phoneOnlyContact,
            mapLatitude: 35.68,
            mapLongitude: 139.76
        })
        expect(completeOffline.hasErrors).toBe(false)
    })
})
