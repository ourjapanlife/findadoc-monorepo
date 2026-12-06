import { describe, expect, it } from 'vitest'
import { buildFacilityUpdatePatch, contactForStorage } from '../src/services/facilityService.js'

describe('buildFacilityUpdatePatch names', () => {
    it('stores a clinic name without the spaces around it', () => {
        const patch = buildFacilityUpdatePatch({ nameEn: ' IS Dental ', nameJa: '　ISデンタル ' })
        expect(patch.name_en).toBe('IS Dental')
        expect(patch.name_ja).toBe('ISデンタル')
    })

    it('leaves a name the edit does not send alone', () => {
        const patch = buildFacilityUpdatePatch({ nameEn: 'Fake Clinic' })
        expect(patch.name_en).toBe('Fake Clinic')
        expect('name_ja' in patch).toBe(false)
    })
})

describe('contactForStorage', () => {
    it('stores address lines, email and website without the spaces around them', () => {
        const contact = contactForStorage({
            phone: '+81312345678',
            email: ' clinic@example.com ',
            website: ' https://clinic.example.com/ ',
            googleMapsUrl: '',
            address: {
                postalCode: ' 100-0001',
                prefectureEn: 'Tokyo',
                cityEn: 'Chiyoda ',
                addressLine1En: ' 1-1 Fake',
                addressLine2En: '2F, Fake Bldg. ',
                prefectureJa: '東京都',
                cityJa: '千代田区',
                addressLine1Ja: 'フェイク1-1 ',
                addressLine2Ja: ''
            }
        }, { clearLocation: false })

        expect(contact.email).toBe('clinic@example.com')
        expect(contact.website).toBe('https://clinic.example.com/')
        expect(contact.address).toMatchObject({
            postalCode: '100-0001',
            cityEn: 'Chiyoda',
            addressLine1En: '1-1 Fake',
            addressLine2En: '2F, Fake Bldg.',
            addressLine1Ja: 'フェイク1-1'
        })
    })

    it('keeps an online clinic without an address', () => {
        expect(contactForStorage({ phone: '', address: null }, { clearLocation: false }).address).toBe(null)
    })
})
