import { describe, expect, it } from 'vitest'
import { isJapanesePublicHoliday, japanesePublicHolidays } from './japaneseHolidays.js'

// The Cabinet Office's published calendars (内閣府「国民の祝日について」).
const HOLIDAYS_2026 = [
    '2026-01-01', '2026-01-12', '2026-02-11', '2026-02-23', '2026-03-20', '2026-04-29',
    '2026-05-03', '2026-05-04', '2026-05-05', '2026-05-06', '2026-07-20', '2026-08-11',
    '2026-09-21', '2026-09-22', '2026-09-23', '2026-10-12', '2026-11-03', '2026-11-23'
]

const HOLIDAYS_2027 = [
    '2027-01-01', '2027-01-11', '2027-02-11', '2027-02-23', '2027-03-21', '2027-03-22',
    '2027-04-29', '2027-05-03', '2027-05-04', '2027-05-05', '2027-07-19', '2027-08-11',
    '2027-09-20', '2027-09-23', '2027-10-11', '2027-11-03', '2027-11-23'
]

describe('japanesePublicHolidays', () => {
    it('matches the published 2026 calendar, with a substitute holiday and a citizens\' holiday', () => {
        expect([...japanesePublicHolidays(2026)].sort()).toEqual(HOLIDAYS_2026)
    })

    it('matches the published 2027 calendar, with the equinox on a Sunday moved to Monday', () => {
        expect([...japanesePublicHolidays(2027)].sort()).toEqual(HOLIDAYS_2027)
    })
})

describe('isJapanesePublicHoliday', () => {
    it('is true on a holiday and false on an ordinary weekday', () => {
        expect(isJapanesePublicHoliday('2026-11-23')).toBe(true)
        expect(isJapanesePublicHoliday('2026-11-24')).toBe(false)
    })

    it('does not count the New Year break after January 1, which is not a public holiday', () => {
        expect(isJapanesePublicHoliday('2027-01-02')).toBe(false)
    })

    it('is false for a value that is not a date key', () => {
        expect(isJapanesePublicHoliday('not-a-date')).toBe(false)
    })
})
