/// <reference types="vitest/globals" />
import { expect } from 'chai'
import { CONSENT_BANNER_HEIGHT_VAR, trackConsentBannerHeight } from '@/utils/consentBannerHeight'

describe('trackConsentBannerHeight', () => {
    afterEach(() => {
        document.documentElement.style.removeProperty(CONSENT_BANNER_HEIGHT_VAR)
    })

    it('publishes the banner height while it is open and clears it when it closes', () => {
        const banner = document.createElement('section')
        Object.defineProperty(banner, 'offsetHeight', { value: 132 })
        const root = document.documentElement

        const stop = trackConsentBannerHeight(banner, root)
        expect(root.style.getPropertyValue(CONSENT_BANNER_HEIGHT_VAR)).to.equal('132px')

        stop()
        expect(root.style.getPropertyValue(CONSENT_BANNER_HEIGHT_VAR)).to.equal('')
    })
})
