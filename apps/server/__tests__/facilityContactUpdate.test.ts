import { describe, expect, it } from 'vitest'
import { faker } from '@faker-js/faker'
import type { ContactInput } from '@findadoc/graphql'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { buildFacilityUpdatePatch, storedContactInput } from '../src/services/facilityService.js'

const STORED_CONTACT: ContactInput = generateRandomCreateFacilityInput().contact

function contactPatch(contact: ContactInput) {
    return buildFacilityUpdatePatch({ contact }, STORED_CONTACT).contact as ContactInput
}

describe('buildFacilityUpdatePatch contact', () => {
    it('keeps the stored website and email when an address edit omits them', () => {
        const addressLine1En = faker.location.streetAddress()
        const patch = contactPatch({
            phone: STORED_CONTACT.phone,
            address: { ...STORED_CONTACT.address, addressLine1En } as ContactInput['address']
        })

        expect(patch.website).toBe(STORED_CONTACT.website)
        expect(patch.email).toBe(STORED_CONTACT.email)
        expect(patch.address?.addressLine1En).toBe(addressLine1En)
    })

    it('keeps the stored website on a phone-only edit', () => {
        // Fake stored phones start +8135, so this one is always new.
        const phone = `+8139${faker.string.numeric(7)}`
        const patch = contactPatch({ phone })

        expect(patch.phone).toBe(phone)
        expect(patch.website).toBe(STORED_CONTACT.website)
    })

    it('saves a new website', () => {
        const website = faker.internet.url()
        const patch = contactPatch({ phone: STORED_CONTACT.phone, website })

        expect(patch.website).toBe(website)
        expect(patch.email).toBe(STORED_CONTACT.email)
    })

    it('clears the website when the moderator empties it', () => {
        const patch = contactPatch({ phone: STORED_CONTACT.phone, website: '' })

        expect(patch.website).toBe('')
    })
})

describe('storedContactInput', () => {
    it('reads a stored contact as it was saved', () => {
        expect(storedContactInput(STORED_CONTACT)).toEqual(STORED_CONTACT)
    })

    it('reads a missing or non-string text field as empty', () => {
        const contact = storedContactInput({ phone: 123, email: null, address: null })

        expect(contact).toEqual({ phone: '', email: '', website: '', googleMapsUrl: '', address: null })
    })

    it('keeps a missing address undefined so storage fills a blank one', () => {
        expect(storedContactInput({ phone: STORED_CONTACT.phone })?.address).toBeUndefined()
    })

    it('reads a non-string address field as empty', () => {
        const contact = storedContactInput({ address: { ...STORED_CONTACT.address, cityEn: 7 } })

        expect(contact?.address?.cityEn).toBe('')
        expect(contact?.address?.cityJa).toBe(STORED_CONTACT.address?.cityJa)
    })

    it('reads anything that is not an object as no contact', () => {
        expect(storedContactInput(null)).toBeNull()
        expect(storedContactInput('contact')).toBeNull()
        expect(storedContactInput([])).toBeNull()
    })
})
