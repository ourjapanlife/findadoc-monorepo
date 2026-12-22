import { afterEach, describe, expect, it, vi } from 'vitest'
import { matchingFacilityId, type FacilityMapIdentity } from '../src/places/facilityMapsMatch.js'
import { allowBookingCall } from '../src/booking/rateLimits.js'
import { getFacilityMatchingMapsUrl } from '../src/services/facilityService.js'
import { ErrorCode } from '../src/result.js'

const aOne: FacilityMapIdentity = {
    id: 'a-one',
    nameEn: 'A-ONE Dental Clinic',
    nameJa: 'A-ONE 歯科クリニック',
    latitude: 35.7140477,
    longitude: 139.6668954
}

const kamitakada: FacilityMapIdentity = {
    id: 'kamitakada',
    nameEn: 'Kamitakada',
    nameJa: '上高田診療所',
    latitude: 35.72,
    longitude: 139.67
}

const iphoneLabel = '〒164-0002 Tokyo, Nakano City, Kamitakada, 2 Chome−57−3 サンシャイン富士 A-ONE歯科クリニック'

describe('matchingFacilityId', () => {
    it('matches the clinic whose name is written into an iPhone Maps link', () => {
        expect(matchingFacilityId(
            { name: iphoneLabel, latitude: null, longitude: null },
            [kamitakada, aOne]
        )).toBe('a-one')
    })

    it('matches a search link by the English name and the stored pin', () => {
        expect(matchingFacilityId(
            { name: 'A-ONE Dental Clinic', latitude: 35.71405, longitude: 139.6669 },
            [aOne, kamitakada]
        )).toBe('a-one')
    })

    it('does not guess when the name and the pin point at different clinics', () => {
        const otherPin = { ...aOne, latitude: 35.8, longitude: 139.8 }
        expect(matchingFacilityId(
            { name: 'A-ONE Dental Clinic', latitude: 35.72, longitude: 139.67 },
            [otherPin, kamitakada]
        )).toBeNull()
    })

    it('does not match a named link to a different clinic on the same block', () => {
        // About 50 meters from A-ONE's pin, inside the 80-meter radius.
        expect(matchingFacilityId(
            { name: 'Sakura Oral Care', latitude: 35.7144, longitude: 139.6672 },
            [aOne, kamitakada]
        )).toBeNull()
    })

    it('matches a link with no place name by its pin alone', () => {
        expect(matchingFacilityId(
            { name: null, latitude: 35.7144, longitude: 139.6672 },
            [aOne, kamitakada]
        )).toBe('a-one')
    })

    it('ignores a pin at 0,0', () => {
        const unset = { ...aOne, latitude: 0, longitude: 0 }
        expect(matchingFacilityId(
            { name: null, latitude: 0, longitude: 0 },
            [unset]
        )).toBeNull()
    })
})

describe('getFacilityMatchingMapsUrl short-link budget', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    const shortLink = 'https://maps.app.goo.gl/FindadocBudgetTest'

    it('refuses a short link with TOO_MANY_REQUESTS, without opening it, once the address has used its budget', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch')
        const address = '203.0.113.91'
        for (let call = 0; call < 20; call++) {
            allowBookingCall('mapsLink', address)
        }

        const result = await getFacilityMatchingMapsUrl(shortLink, { shortLinkBudgetIp: address })

        // "No match" here would let the form take a listed clinic for a new one.
        expect(result).toEqual({
            data: null,
            hasErrors: true,
            errors: [{ field: 'url', errorCode: ErrorCode.TOO_MANY_REQUESTS, httpStatus: 429 }]
        })
        expect(fetchSpy).not.toHaveBeenCalled()
    })

    it('opens a short link for a caller with no budget, such as a moderator', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline in tests'))

        const result = await getFacilityMatchingMapsUrl(shortLink)

        expect(result.data).toBeNull()
        expect(fetchSpy).toHaveBeenCalled()
    })
})
