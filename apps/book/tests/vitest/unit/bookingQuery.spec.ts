import { describe, expect, it } from 'vitest'
import { parseBookingQuery } from '@findadoc/web-base/utils/booking/query'
import { resolveDuration } from '@findadoc/web-base/utils/booking/durations'

describe('the Book page query', () => {
    it('reads industry query params and ignores unknown durations', () => {
        expect(parseBookingQuery({
            duration: '30',
            start: '2026-11-05T01:00:00.000Z',
            practitioner: 'hp-1',
            form: 'findadoc-intake-v1',
            service: 'consult'
        })).toEqual({
            duration: 30,
            start: '2026-11-05T01:00:00.000Z',
            practitioner: 'hp-1',
            form: 'findadoc-intake-v1',
            service: 'consult'
        })
        expect(parseBookingQuery({ duration: '20' }).duration).toBe(undefined)
        expect(resolveDuration(45, [15, 30, 45, 60])).toBe(45)
        expect(resolveDuration(20, [15, 45])).toBe(15)
        expect(resolveDuration(undefined, [15, 30, 45, 60], 45)).toBe(45)
        expect(resolveDuration(undefined, [15, 30], 45)).toBe(30)
    })
})
