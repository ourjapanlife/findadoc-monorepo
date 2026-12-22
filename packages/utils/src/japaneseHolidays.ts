/**
 * Japanese public holidays (国民の祝日) for a 'YYYY-MM-DD' day, so a clinic's "today" hours use its
 * public-holiday hours on a holiday. The rules follow the current 祝日法: fixed dates, Happy Monday
 * holidays, the two equinoxes, the substitute holiday (振替休日), and the citizens' holiday
 * (国民の休日). Equinox days use the standard formula, which holds from 1980 to 2099; the Cabinet
 * announces each year's dates in February of the year before. A one-off date move by special law
 * (as for the 2020 and 2021 Olympics) is not covered.
 */

const MONDAY = 1
const SUNDAY = 0

function utcDate(year: number, month: number, day: number): Date {
    return new Date(Date.UTC(year, month - 1, day))
}

function dayOfMonth(year: number, month: number, day: number): number {
    return utcDate(year, month, day).getUTCDate()
}

/** The day of the month of the nth Monday. */
function nthMonday(year: number, month: number, nth: number): number {
    const firstWeekday = utcDate(year, month, 1).getUTCDay()
    const firstMonday = 1 + ((MONDAY - firstWeekday + 7) % 7)
    return firstMonday + (nth - 1) * 7
}

function equinoxDay(year: number, base: number): number {
    const sinceBase = year - 1980
    return Math.floor(base + 0.242194 * sinceBase - Math.floor(sinceBase / 4))
}

/** Holidays named in the law, before substitute and citizens' holidays. 'MM-DD' keys. */
function namedHolidays(year: number): Set<string> {
    const days: [number, number][] = [
        [1, 1],
        [1, nthMonday(year, 1, 2)],
        [2, 11],
        [2, 23],
        [3, equinoxDay(year, 20.8431)],
        [4, 29],
        [5, 3],
        [5, 4],
        [5, 5],
        [7, nthMonday(year, 7, 3)],
        [8, 11],
        [9, nthMonday(year, 9, 3)],
        [9, equinoxDay(year, 23.2488)],
        [10, nthMonday(year, 10, 2)],
        [11, 3],
        [11, 23]
    ]
    return new Set(days.map(([month, day]) => monthDayKey(month, dayOfMonth(year, month, day))))
}

function monthDayKey(month: number, day: number): string {
    return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function keyOf(date: Date): string {
    return date.toISOString().slice(0, 10)
}

function shiftDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
}

/** Every public holiday in a year, as 'YYYY-MM-DD' keys. */
export function japanesePublicHolidays(year: number): Set<string> {
    const named = namedHolidays(year)
    const holidays = new Set([...named].map(monthDay => `${year}-${monthDay}`))

    // 国民の休日: a weekday between two named holidays is a holiday.
    for (const monthDay of named) {
        const dayAfter = shiftDays(new Date(`${year}-${monthDay}T00:00:00.000Z`), 1)
        const twoDaysAfter = shiftDays(dayAfter, 1)
        if (!holidays.has(keyOf(dayAfter)) && holidays.has(keyOf(twoDaysAfter)) && dayAfter.getUTCDay() !== SUNDAY) {
            holidays.add(keyOf(dayAfter))
        }
    }

    // 振替休日: a named holiday on a Sunday moves to the next day that is not already a holiday.
    // A citizens' holiday is not a named holiday, so it never moves.
    for (const key of [...named].map(monthDay => `${year}-${monthDay}`).sort()) {
        const date = new Date(`${key}T00:00:00.000Z`)
        if (date.getUTCDay() === SUNDAY) {
            let substitute = shiftDays(date, 1)
            while (holidays.has(keyOf(substitute))) {
                substitute = shiftDays(substitute, 1)
            }
            holidays.add(keyOf(substitute))
        }
    }

    return holidays
}

/** True when a 'YYYY-MM-DD' day is a Japanese public holiday. */
export function isJapanesePublicHoliday(dateKey: string): boolean {
    const year = Number(dateKey.slice(0, 4))
    if (!Number.isInteger(year)) {
        return false
    }
    return japanesePublicHolidays(year).has(dateKey)
}
