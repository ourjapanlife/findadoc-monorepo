import { expect } from 'vitest'
import { formatJapanDateTime, viewerTimeLabel } from '@findadoc/web-base/utils/booking/japanTime'
import { intlLocale } from '@findadoc/web-base/utils/intlLocale'

// 09:00 on Monday 2 November 2026 in Japan is 19:00 on Sunday 1 November in New York.
const NINE_AM_JST = '2026-11-02T00:00:00.000Z'

describe('booking Japan time', () => {
    describe('patient local time', () => {
        it('is hidden when the browser is on Japan time', () => {
            expect(viewerTimeLabel(NINE_AM_JST, 'en-US', 'Asia/Tokyo')).to.equal(null)
        })

        it('names the weekday when the local day differs', () => {
            expect(viewerTimeLabel(NINE_AM_JST, 'en-US', 'America/New_York')).to.equal('Sun 07:00 PM')
        })

        it('shows only the time on the same day', () => {
            expect(viewerTimeLabel(NINE_AM_JST, 'en-GB', 'Asia/Bangkok')).to.equal('07:00')
        })
    })

    it('formats an appointment as Japan time with the zone named', () => {
        expect(formatJapanDateTime(NINE_AM_JST, 'ja-JP')).to.contain('09:00').and.contain('JST')
    })

    it('turns site locale codes into Intl tags', () => {
        expect(intlLocale('ja_JP')).to.equal('ja-JP')
        expect(() => new Intl.DateTimeFormat(intlLocale('en_US'))).not.to.throw()
    })
})
