import { describe, expect, it } from 'vitest'
import { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'
import { listingErrorMessage } from '~/utils/listingErrors'

const t = (key: string): string => key

describe('listingErrorMessage', () => {
    it('names the listing errors the claimant can act on', () => {
        expect(listingErrorMessage(ErrorCode.CONTACT_CODE_WRONG, t)).to.equal('listing.errors.codeWrong')
        expect(listingErrorMessage(ErrorCode.LISTING_ALREADY_MANAGED, t)).to.equal('listing.errors.alreadyManaged')
    })

    it('falls back to the general message', () => {
        expect(listingErrorMessage(ErrorCode.INTERNAL_SERVER_ERROR, t)).to.equal('clinicDashboard.saveFailed')
        expect(listingErrorMessage(null, t)).to.equal('clinicDashboard.saveFailed')
    })
})
