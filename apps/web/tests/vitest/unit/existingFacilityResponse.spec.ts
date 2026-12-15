/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { FacilityMatchCheckLimitedError, facilityMatchFromResponse } from '@findadoc/web-base/utils/existingFacility'
import { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'

describe('facilityMatchFromResponse', () => {
    it('refuses to read a rate-limited check as no match', () => {
        expect(() => facilityMatchFromResponse({
            data: undefined,
            hasErrors: true,
            errors: [{ message: 'limited', code: ErrorCode.TOO_MANY_REQUESTS, field: 'url' }]
        })).to.throw(FacilityMatchCheckLimitedError)
    })

    it('reads another failure as no match, so the form is not blocked for good', () => {
        expect(facilityMatchFromResponse({
            data: undefined,
            hasErrors: true,
            errors: [{ message: 'down', code: ErrorCode.SERVER_ERROR, field: undefined }]
        })).to.equal(null)
    })

    it('returns the matching clinic', () => {
        const match = facilityMatchFromResponse({
            data: { facilityMatchingMapsUrl: { id: 'f1', nameEn: 'Clinic', nameJa: 'クリニック' } },
            hasErrors: false
        })

        expect(match?.id).to.equal('f1')
    })
})
