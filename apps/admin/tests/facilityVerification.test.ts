import { describe, expect, it } from 'vitest'
import { FacilityVerificationStatus } from '@findadoc/graphql'
import { canConfirmFacility, changedVerificationStatus } from '../utils/facilityVerification'

const CITY = '00000000-0000-4000-8000-000000000001'
const WEBSITE = 'https://clinic.example.jp'
const { Confirmed, Unverified, UnverifiedLocation } = FacilityVerificationStatus

describe('canConfirmFacility', () => {
    it('needs a city for an in-person facility', () => {
        expect(canConfirmFacility({ online: false, cityId: CITY })).toBe(true)
        expect(canConfirmFacility({ online: false, cityId: '', website: WEBSITE })).toBe(false)
    })

    it('needs an https website for an online facility', () => {
        expect(canConfirmFacility({ online: true, cityId: '', website: WEBSITE })).toBe(true)
        expect(canConfirmFacility({ online: true, cityId: '', website: '' })).toBe(false)
        expect(canConfirmFacility({ online: true, cityId: '', website: 'http://clinic.example.jp' })).toBe(false)
    })
})

describe('changedVerificationStatus', () => {
    const onlineOriginal = { verificationStatus: UnverifiedLocation, cityId: null, online: true }

    it('sends confirmed for an online facility, which has no city', () => {
        expect(changedVerificationStatus(Confirmed, { online: true, cityId: '' }, onlineOriginal)).toBe(Confirmed)
    })

    it('sends nothing for an online facility left unverified', () => {
        expect(changedVerificationStatus(Unverified, { online: true, cityId: '' }, onlineOriginal)).toBeUndefined()
    })

    it('still sends nothing for an in-person facility with no city', () => {
        expect(changedVerificationStatus(Confirmed, { online: false, cityId: ' ' }, {
            verificationStatus: UnverifiedLocation,
            cityId: null
        })).toBeUndefined()
    })
})
