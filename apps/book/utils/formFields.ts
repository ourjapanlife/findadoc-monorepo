import { BookingPhoneRegion, type BookingFormField } from '@findadoc/graphql'
import { formatJapanPhone, PHONE_DISPLAY } from '@findadoc/utils'

/**
 * The same rules the API applies in `apps/server/src/booking/formDefinitions.ts`:
 * a field with `showWhen` is shown, required, and sent only while that other
 * answer matches, a DATE's `min`/`max` are whole calendar years from today
 * in Japan time, and a JP phone field takes a Japanese number only.
 */

/** Japan has no daylight saving time. */
const JST_OFFSET_MS = 9 * 60 * 60 * 1000
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export function fieldIsShown(
    field: Pick<BookingFormField, 'showWhen'>,
    answerFor: (fieldId: string) => string
): boolean {
    const condition = field.showWhen
    if (condition === null || condition === undefined) {
        return true
    }
    const answer = answerFor(condition.fieldId)
    if (answer === '') {
        return false
    }
    return answer === condition.equals || (condition.anyOf ?? []).includes(answer)
}

/** A phone answer needs this many digits when the field takes any country. */
const MIN_PHONE_DIGITS = 8

/**
 * The phone answer to send, or null when this field does not accept it. A JP field takes
 * any spelling of a Japanese number and returns the domestic form, `090-1234-5678`.
 */
export function phoneAnswer(field: Pick<BookingFormField, 'phoneRegion'>, raw: string): string | null {
    if (field.phoneRegion === BookingPhoneRegion.Jp) {
        return formatJapanPhone(raw, PHONE_DISPLAY.NATIONAL)
    }
    return raw.replace(/\D/g, '').length >= MIN_PHONE_DIGITS ? raw : null
}

/**
 * The message key for a phone that cannot take a text. A field that takes only Japanese
 * numbers asks for a Japanese mobile, because an overseas one would fail its own check.
 */
export function smsNotMobileMessageKey(field: Pick<BookingFormField, 'phoneRegion'> | undefined): string {
    const japanOnly = field?.phoneRegion !== null && field?.phoneRegion !== undefined
    return japanOnly ? 'bookingPage.errors.smsPhoneNotMobileJapan' : 'bookingPage.errors.smsPhoneNotMobile'
}

export type SmsCodeRequest = { clinicKey: string, phone: string }

/**
 * True when a code that comes back still belongs to the form: SMS is still chosen, for the same
 * clinic and phone it was asked for. A patient can change the phone while the code is on its way.
 */
export function smsCodeResponseIsCurrent(asked: SmsCodeRequest, form: SmsCodeRequest & { bySms: boolean }): boolean {
    return form.bySms && form.clinicKey === asked.clinicKey && form.phone === asked.phone
}

function isoDate(year: number, monthIndex: number, day: number): string {
    return `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Today in Japan moved by whole calendar years, as `YYYY-MM-DD`, for a date input's
 * `min` or `max`. 29 February in a year without one becomes 28 February.
 */
export function japanDateYearsFromToday(
    years: number | null | undefined,
    now: Date = new Date()
): string | undefined {
    if (years === null || years === undefined) {
        return undefined
    }
    const japanNow = new Date(now.getTime() + JST_OFFSET_MS)
    const year = japanNow.getUTCFullYear() + Math.trunc(years)
    const monthIndex = japanNow.getUTCMonth()
    const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
    return isoDate(year, monthIndex, Math.min(japanNow.getUTCDate(), lastDay))
}

/** A real calendar day, `YYYY-MM-DD`, inside the field's range. */
export function dateAnswerIsValid(
    raw: string,
    range: Pick<BookingFormField, 'min' | 'max'>,
    now: Date = new Date()
): boolean {
    const match = ISO_DATE_PATTERN.exec(raw)
    if (match === null) {
        return false
    }
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
    const parsed = new Date(Date.UTC(year, month - 1, day))
    if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
        return false
    }
    // Same-width ISO dates compare in calendar order.
    const earliest = japanDateYearsFromToday(range.min, now)
    const latest = japanDateYearsFromToday(range.max, now)
    if (earliest !== undefined && raw < earliest) {
        return false
    }
    if (latest !== undefined && raw > latest) {
        return false
    }
    return true
}
