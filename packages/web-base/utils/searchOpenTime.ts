import { OpeningDay, type OpeningHours } from '@findadoc/graphql'
import { normalizeOpeningHours, openingMinutes } from '@findadoc/utils'
import { jstDateKey } from '@findadoc/web-base/utils/booking/japanTime'
import { openingDayOn } from '@findadoc/web-base/utils/openingHours'

/*
 * The "Open" pills in More filters on /search. Unlike the other more filters, these never hide a
 * clinic: open clinics move to the top, clinics with unknown hours follow, and closed clinics stay
 * in the list, dimmed like doctors who do not match. Someone who keeps scrolling still sees every
 * clinic. "Open now" is the default, so the URL carries only the other words (`open=weekends`).
 */

export const OPEN_TIME = {
    OPEN_NOW: 'open-now',
    WEEKENDS: 'weekends',
    HOLIDAYS: 'holidays',
    ALL: 'all'
} as const

export type OpenTime = typeof OPEN_TIME[keyof typeof OPEN_TIME]

export const OPEN_TIMES: readonly OpenTime[] = [OPEN_TIME.OPEN_NOW, OPEN_TIME.WEEKENDS, OPEN_TIME.HOLIDAYS, OPEN_TIME.ALL]

export const DEFAULT_OPEN_TIME: OpenTime = OPEN_TIME.OPEN_NOW

export function isOpenTime(value: unknown): value is OpenTime {
    return typeof value === 'string' && (OPEN_TIMES as readonly string[]).includes(value)
}

export const OPEN_STATUS = {
    OPEN: 'open',
    UNKNOWN: 'unknown',
    CLOSED: 'closed'
} as const

export type OpenStatus = typeof OPEN_STATUS[keyof typeof OPEN_STATUS]

/** A moment in Japan time: the date the hours apply to, and minutes since midnight. */
export type JapanMoment = { dateKey: string, minutes: number }

const JST_OFFSET_MS = 9 * 60 * 60 * 1000

/** The Japan date and time of an instant. Clinic hours are stored in Japan time. */
export function japanMoment(instant: Date): JapanMoment {
    const shifted = new Date(instant.getTime() + JST_OFFSET_MS)
    return { dateKey: jstDateKey(instant), minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() }
}

function openOnDay(blocks: readonly OpeningHours[], day: OpeningDay): boolean {
    return blocks.some(block => block.day === day)
}

function openAt(blocks: readonly OpeningHours[], day: OpeningDay, minutes: number): boolean {
    return blocks.some(block => {
        const opens = openingMinutes(block.opens)
        const closes = openingMinutes(block.closes)
        return block.day === day && opens !== null && closes !== null && opens <= minutes && minutes < closes
    })
}

/**
 * Whether a clinic is open for the picked time. Empty hours are unknown, never closed. Once any hours
 * are known, a day with no block is closed, the same rule as the clinic page.
 */
export function openStatus(
    hours: readonly OpeningHours[] | null | undefined,
    openTime: OpenTime,
    now: JapanMoment | null
): OpenStatus {
    const blocks = normalizeOpeningHours(hours ?? [])
    if (!blocks.length || openTime === OPEN_TIME.ALL) {
        return OPEN_STATUS.UNKNOWN
    }
    let open: boolean
    if (openTime === OPEN_TIME.WEEKENDS) {
        open = openOnDay(blocks, OpeningDay.Saturday) || openOnDay(blocks, OpeningDay.Sunday)
    } else if (openTime === OPEN_TIME.HOLIDAYS) {
        open = openOnDay(blocks, OpeningDay.PublicHoliday)
    } else if (now) {
        open = openAt(blocks, openingDayOn(now.dateKey), now.minutes)
    } else {
        // "Now" is read in the browser only; until then nobody is ranked.
        return OPEN_STATUS.UNKNOWN
    }
    return open ? OPEN_STATUS.OPEN : OPEN_STATUS.CLOSED
}

const STATUS_LABEL_KEYS: Readonly<Record<Exclude<OpenTime, 'all'>, Record<'open' | 'closed', string>>> = {
    'open-now': { open: 'search.cardOpenNow', closed: 'search.cardClosedNow' },
    weekends: { open: 'search.cardOpenWeekends', closed: 'search.cardClosedWeekends' },
    holidays: { open: 'search.cardOpenHolidays', closed: 'search.cardClosedHolidays' }
}

/** The message key that says on a result card whether the clinic is open for the picked time. */
export function openStatusLabelKey(openTime: OpenTime, status: OpenStatus | undefined): string | undefined {
    if (openTime === OPEN_TIME.ALL || status === undefined || status === OPEN_STATUS.UNKNOWN) {
        return undefined
    }
    return STATUS_LABEL_KEYS[openTime][status]
}

const STATUS_RANK: Readonly<Record<OpenStatus, number>> = { open: 0, unknown: 1, closed: 2 }

/**
 * Open clinics first, then unknown hours, then closed ones, each group in the order it came in (so a
 * distance sort holds within each group). Nothing is removed; each result carries its status for dimming.
 */
export function sortByOpenTime<T extends { openingHours?: readonly OpeningHours[] | null }>(
    results: readonly T[],
    openTime: OpenTime,
    now: JapanMoment | null
): (T & { openStatus: OpenStatus })[] {
    return results
        .map((result, index) => ({ result: { ...result, openStatus: openStatus(result.openingHours, openTime, now) }, index }))
        .sort((a, b) => STATUS_RANK[a.result.openStatus] - STATUS_RANK[b.result.openStatus] || a.index - b.index)
        .map(entry => entry.result)
}

/**
 * The pills worth offering for these results: Open now and All clinics always, Weekends and Public
 * holidays only when a clinic in the results is open then, so a pill never leads to an empty top.
 */
export function availableOpenTimesFor(
    results: readonly { openingHours?: readonly OpeningHours[] | null }[]
): Set<OpenTime> {
    const available = new Set<OpenTime>([OPEN_TIME.OPEN_NOW, OPEN_TIME.ALL])
    for (const openTime of [OPEN_TIME.WEEKENDS, OPEN_TIME.HOLIDAYS]) {
        if (results.some(result => openStatus(result.openingHours, openTime, null) === OPEN_STATUS.OPEN)) {
            available.add(openTime)
        }
    }
    return available
}

/** The URL word, or undefined for the default so a plain search keeps a clean URL. */
export function openTimeSearchParam(openTime: OpenTime | undefined): string | undefined {
    return openTime && openTime !== DEFAULT_OPEN_TIME ? openTime : undefined
}

/** The open time a link asks for, or undefined (the default) when it names none or an unknown word. */
export function parseOpenTime(raw: string | undefined): OpenTime | undefined {
    return isOpenTime(raw) && raw !== DEFAULT_OPEN_TIME ? raw : undefined
}
