import { describe, expect, it } from 'vitest'
import { OpeningDay, type OpeningHours } from '@findadoc/graphql'
import { buildSearchQuery, parseSearchQuery } from '@findadoc/web-base/utils/searchDirectory'
import {
    openStatusLabelKey,
    availableOpenTimesFor,
    japanMoment,
    OPEN_STATUS,
    OPEN_TIME,
    openStatus,
    sortByOpenTime
} from '@findadoc/web-base/utils/searchOpenTime'

function block(day: OpeningDay, opens: string, closes: string): OpeningHours {
    return { day, opens, closes } as OpeningHours
}

const weekdayClinic = [block(OpeningDay.Monday, '09:00', '12:30'), block(OpeningDay.Monday, '14:00', '18:00')]
const saturdayClinic = [block(OpeningDay.Saturday, '09:00', '13:00')]
const holidayClinic = [block(OpeningDay.PublicHoliday, '10:00', '16:00')]

// 2026-12-07 is a Monday. 2026-11-23 is Labor Thanksgiving Day, a public holiday (also a Monday).
const mondayMorning = { dateKey: '2026-12-07', minutes: 10 * 60 }
const mondayLunch = { dateKey: '2026-12-07', minutes: 13 * 60 }
const holidayMorning = { dateKey: '2026-11-23', minutes: 11 * 60 }

describe('openStatus', () => {
    it('is open inside a block and closed between blocks, in Japan time', () => {
        expect(openStatus(weekdayClinic, OPEN_TIME.OPEN_NOW, mondayMorning)).toBe(OPEN_STATUS.OPEN)
        expect(openStatus(weekdayClinic, OPEN_TIME.OPEN_NOW, mondayLunch)).toBe(OPEN_STATUS.CLOSED)
    })

    it('uses the public-holiday row on a public holiday', () => {
        expect(openStatus(weekdayClinic, OPEN_TIME.OPEN_NOW, holidayMorning)).toBe(OPEN_STATUS.CLOSED)
        expect(openStatus(holidayClinic, OPEN_TIME.OPEN_NOW, holidayMorning)).toBe(OPEN_STATUS.OPEN)
    })

    it('treats unknown hours as unknown, never closed', () => {
        expect(openStatus([], OPEN_TIME.OPEN_NOW, mondayMorning)).toBe(OPEN_STATUS.UNKNOWN)
        expect(openStatus(null, OPEN_TIME.WEEKENDS, null)).toBe(OPEN_STATUS.UNKNOWN)
    })

    it('ranks nobody before the browser knows the time', () => {
        expect(openStatus(weekdayClinic, OPEN_TIME.OPEN_NOW, null)).toBe(OPEN_STATUS.UNKNOWN)
    })

    it('answers weekends and public holidays from those rows', () => {
        expect(openStatus(saturdayClinic, OPEN_TIME.WEEKENDS, null)).toBe(OPEN_STATUS.OPEN)
        expect(openStatus(weekdayClinic, OPEN_TIME.WEEKENDS, null)).toBe(OPEN_STATUS.CLOSED)
        expect(openStatus(holidayClinic, OPEN_TIME.HOLIDAYS, null)).toBe(OPEN_STATUS.OPEN)
        expect(openStatus(saturdayClinic, OPEN_TIME.HOLIDAYS, null)).toBe(OPEN_STATUS.CLOSED)
    })
})

describe('sortByOpenTime', () => {
    const results = [
        { id: 'closed', openingHours: saturdayClinic },
        { id: 'unknown', openingHours: [] },
        { id: 'open', openingHours: weekdayClinic },
        { id: 'also-open', openingHours: weekdayClinic }
    ]

    it('puts open clinics first and keeps every clinic, closed ones last', () => {
        const sorted = sortByOpenTime(results, OPEN_TIME.OPEN_NOW, mondayMorning)
        expect(sorted.map(result => result.id)).toEqual(['open', 'also-open', 'unknown', 'closed'])
        expect(sorted.map(result => result.openStatus)).toEqual(['open', 'open', 'unknown', 'closed'])
    })

    it('keeps the incoming order for all clinics', () => {
        expect(sortByOpenTime(results, OPEN_TIME.ALL, mondayMorning).map(result => result.id))
            .toEqual(['closed', 'unknown', 'open', 'also-open'])
    })
})

describe('japanMoment', () => {
    it('reads the date and minutes in Japan time', () => {
        expect(japanMoment(new Date('2026-12-06T23:30:00Z'))).toEqual({ dateKey: '2026-12-07', minutes: 8 * 60 + 30 })
    })
})

describe('open time in the URL', () => {
    it('leaves the default out and keeps the other words', () => {
        expect(buildSearchQuery({ openTime: OPEN_TIME.OPEN_NOW })).toEqual({})
        expect(buildSearchQuery({ openTime: OPEN_TIME.WEEKENDS })).toEqual({ open: 'weekends' })
        expect(parseSearchQuery({ open: 'holidays' }).openTime).toBe(OPEN_TIME.HOLIDAYS)
        expect(parseSearchQuery({ open: 'midnight' }).openTime).toBeUndefined()
    })
})

describe('availableOpenTimesFor', () => {
    it('offers weekends and public holidays only when a clinic in the results is open then', () => {
        expect([...availableOpenTimesFor([{ openingHours: weekdayClinic }, { openingHours: [] }])])
            .toEqual([OPEN_TIME.OPEN_NOW, OPEN_TIME.ALL])
        expect([...availableOpenTimesFor([{ openingHours: saturdayClinic }, { openingHours: holidayClinic }])])
            .toEqual([OPEN_TIME.OPEN_NOW, OPEN_TIME.ALL, OPEN_TIME.WEEKENDS, OPEN_TIME.HOLIDAYS])
    })
})

describe('openStatusLabelKey', () => {
    it('names the status for the picked time', () => {
        expect(openStatusLabelKey(OPEN_TIME.OPEN_NOW, 'closed')).toBe('search.cardClosedNow')
        expect(openStatusLabelKey(OPEN_TIME.WEEKENDS, 'open')).toBe('search.cardOpenWeekends')
        expect(openStatusLabelKey(OPEN_TIME.HOLIDAYS, 'closed')).toBe('search.cardClosedHolidays')
    })

    it('says nothing for unknown hours or all clinics', () => {
        expect(openStatusLabelKey(OPEN_TIME.OPEN_NOW, 'unknown')).toBeUndefined()
        expect(openStatusLabelKey(OPEN_TIME.OPEN_NOW, undefined)).toBeUndefined()
        expect(openStatusLabelKey(OPEN_TIME.ALL, 'closed')).toBeUndefined()
    })
})
