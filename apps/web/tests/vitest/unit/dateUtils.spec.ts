import { describe, expect, it } from 'vitest'
import { formatToReadableDate } from '@findadoc/web-base/utils/dateUtils'

describe('formatToReadableDate', () => {
    it('shows the time in Japan whatever the reader\'s time zone', () => {
        expect(formatToReadableDate('2025-07-01T15:30:00Z')).toContain('00:30')
        expect(formatToReadableDate('2025-07-01T15:30:00Z')).toContain('Jul 02')
    })

    it('names the date in the reader\'s language', () => {
        expect(formatToReadableDate('2025-07-01T03:00:00Z', 'ja-JP')).toContain('2025年7月01日')
    })
})
