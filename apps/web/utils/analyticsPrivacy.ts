/**
 * The last check before an analytics event leaves the browser.
 *
 * Umami keeps events against a visitor, so every property is treated as if it were personal data
 * under GDPR and APPI unless it is plainly a fixed label or a listing count. The catalog in
 * `analyticsEvents.ts` is the first control: only listed keys and listed values get through.
 * This module is the backstop. It does not try to recognise personal data and let the rest
 * through. It accepts one narrow shape and refuses everything else:
 *
 * - an event name: a short English phrase, `Filter clicked`;
 * - a property key: a short `snake_case` word that does not name a personal field, or a
 *   yes/no flag (`has_phone`, `wrong_contact`) whose value is exactly `yes` or `no`;
 * - a string value: a short lowercase ASCII label, `self-pay` or `credit_card`;
 * - a number value: a whole listing count from 0 to `LISTING_COUNT_CAP`.
 *
 * The named reasons (email, phone, url, ...) are there so a test and a reviewer can see why a
 * value was refused. A value that matches none of them is still refused if it is not a label.
 *
 * Errors name the event, the key, and the reason. They never repeat the value, because the value
 * is the thing that may be personal.
 */

/** Listing counts only. Anything larger is an id or a bug. */
export const LISTING_COUNT_CAP = 10_000

/** No event needs more. A wide payload is a row or an input object, not a set of flags. */
export const MAX_EVENT_PROPERTIES = 12

const MAX_LABEL_LENGTH = 32
const MAX_EVENT_NAME_LENGTH = 40

export const PII_REASON = {
    NOT_A_PLAIN_OBJECT: 'not_a_plain_object',
    TOO_MANY_PROPERTIES: 'too_many_properties',
    EVENT_NAME_SHAPE: 'event_name_shape',
    KEY_SHAPE: 'key_shape',
    PERSONAL_KEY: 'personal_key',
    VALUE_TYPE: 'value_type',
    NOT_A_COUNT: 'not_a_count',
    FLAG_NOT_YES_NO: 'flag_not_yes_no',
    EMAIL: 'email',
    URL: 'url',
    IP_ADDRESS: 'ip_address',
    UUID: 'uuid',
    TOKEN: 'token',
    DATE: 'date',
    POSTAL_CODE: 'postal_code',
    PHONE: 'phone',
    LONG_NUMBER: 'long_number',
    NON_ASCII: 'non_ascii',
    WHITESPACE: 'whitespace',
    TOO_LONG: 'too_long',
    NOT_A_LABEL: 'not_a_label'
} as const

export type PiiReason = typeof PII_REASON[keyof typeof PII_REASON]

export type PiiFinding = {
    /** The property key, or `(event)` for the name or the payload as a whole. */
    field: string
    reason: PiiReason
}

/**
 * Words that name a fact about a person, a record, or a place. A key made of any of them is
 * refused even with an allowed value: `user_id: 'yes'` is still the wrong question to ask.
 */
const PERSONAL_KEY_WORDS: ReadonlySet<string> = new Set([
    'name', 'names', 'firstname', 'lastname', 'fullname', 'kana', 'kanji', 'romaji',
    'email', 'mail', 'phone', 'tel', 'mobile', 'fax',
    'address', 'street', 'postal', 'postcode', 'zip', 'building',
    'birth', 'birthday', 'dob', 'age',
    'ip', 'user', 'username', 'uid', 'id', 'ids', 'account', 'visitor', 'patient', 'session',
    'token', 'password', 'secret', 'key',
    'query', 'text', 'message', 'note', 'comment', 'answer', 'free',
    'lat', 'lng', 'lon', 'latitude', 'longitude', 'location', 'position', 'coords', 'geo',
    'url', 'href', 'link', 'path', 'slug', 'file', 'filename',
    'mynumber', 'number', 'insurer', 'card', 'diagnosis', 'symptom', 'symptoms', 'condition', 'medication'
])

/*
 * A flag key asks whether a listing or a form has a thing (`has_phone`) or which reason box was
 * ticked (`wrong_contact`). It may name a personal field because its value can only be yes or no.
 */
const FLAG_PREFIXES: readonly string[] = ['has_', 'wrong_']
const FLAG_VALUES: readonly string[] = ['yes', 'no']

function isFlagKey(key: string): boolean {
    return FLAG_PREFIXES.some(prefix => key.startsWith(prefix))
}

const EVENT_NAME_SHAPE = /^[A-Z][a-z]*(?: [a-z]+)*$/
const KEY_SHAPE = /^[a-z][a-z]*(?:_[a-z]+)*$/
const LABEL_SHAPE = /^[a-z][a-z-]*(?:_[a-z-]+)*$/

/** Each check names one kind of personal data. Order matters only for which reason is reported. */
const VALUE_CHECKS: readonly { reason: PiiReason, test: (value: string) => boolean }[] = [
    { reason: PII_REASON.NON_ASCII, test: value => /[^\x20-\x7e]/.test(value) },
    { reason: PII_REASON.EMAIL, test: value => value.includes('@') },
    { reason: PII_REASON.URL, test: value => /[a-z][a-z0-9+.-]*:|^\/\/|www\.|\.[a-z]{2,}(?:\/|$)/i.test(value) },
    { reason: PII_REASON.IP_ADDRESS, test: value => /\b\d{1,3}(?:\.\d{1,3}){3}\b|[0-9a-f]{0,4}(?::[0-9a-f]{0,4}){2,}/i.test(value) },
    { reason: PII_REASON.UUID, test: value => /[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}/i.test(value) },
    { reason: PII_REASON.TOKEN, test: value => /^[\w-]+\.[\w-]+\.[\w-]+$|[0-9a-f]{16,}|[A-Za-z0-9+/_-]{24,}/i.test(value) },
    { reason: PII_REASON.DATE, test: value => /\d{2,4}[-/.]\d{1,2}[-/.]\d{1,4}/.test(value) },
    { reason: PII_REASON.PHONE, test: value => isPhoneShaped(value) },
    { reason: PII_REASON.POSTAL_CODE, test: value => /\b\d{3}-\d{4}\b/.test(value) },
    { reason: PII_REASON.LONG_NUMBER, test: value => (value.match(/\d/g)?.length ?? 0) >= 4 },
    { reason: PII_REASON.WHITESPACE, test: value => /\s/.test(value) },
    { reason: PII_REASON.TOO_LONG, test: value => value.length > MAX_LABEL_LENGTH },
    { reason: PII_REASON.NOT_A_LABEL, test: value => !LABEL_SHAPE.test(value) }
]

function isPhoneShaped(value: string): boolean {
    const digits = value.replace(/\D/g, '')
    return digits.length >= 8 && /^[+\d\s().-]+$/.test(value)
}

/** Why one property value is not safe to send, or null when it is a label or a listing count. */
export function findPiiInValue(value: unknown): PiiReason | null {
    if (typeof value === 'number') {
        return Number.isInteger(value) && value >= 0 && value <= LISTING_COUNT_CAP ? null : PII_REASON.NOT_A_COUNT
    }
    if (typeof value !== 'string') return PII_REASON.VALUE_TYPE
    return VALUE_CHECKS.find(check => check.test(value))?.reason ?? null
}

/** Why a property key is not safe to send, or null. A flag key is checked with its value. */
export function findPiiInKey(key: string): PiiReason | null {
    if (!KEY_SHAPE.test(key) || key.length > MAX_LABEL_LENGTH) return PII_REASON.KEY_SHAPE
    if (isFlagKey(key)) return null
    return key.split('_').some(word => PERSONAL_KEY_WORDS.has(word)) ? PII_REASON.PERSONAL_KEY : null
}

function findPiiInProperty(key: string, value: unknown): PiiReason | null {
    const keyReason = findPiiInKey(key)
    if (keyReason !== null) return keyReason
    if (isFlagKey(key)) {
        return typeof value === 'string' && FLAG_VALUES.includes(value) ? null : PII_REASON.FLAG_NOT_YES_NO
    }
    return findPiiInValue(value)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
    const prototype: unknown = Object.getPrototypeOf(value)
    return prototype === Object.prototype || prototype === null
}

/** The first problem in an event, or null when every part of it is a fixed label or a count. */
export function findPiiInEvent(name: string, payload: unknown): PiiFinding | null {
    if (name.length > MAX_EVENT_NAME_LENGTH || !EVENT_NAME_SHAPE.test(name)) {
        return { field: '(event)', reason: PII_REASON.EVENT_NAME_SHAPE }
    }
    if (payload === undefined) return null
    if (!isPlainObject(payload)) return { field: '(event)', reason: PII_REASON.NOT_A_PLAIN_OBJECT }

    const entries = Object.entries(payload)
    if (entries.length > MAX_EVENT_PROPERTIES) return { field: '(event)', reason: PII_REASON.TOO_MANY_PROPERTIES }

    for (const [key, value] of entries) {
        const reason = findPiiInProperty(key, value)
        if (reason !== null) {
            // A refused key may itself be input, so it is not echoed either.
            return { field: findPiiInKey(key) === null ? key : '(key)', reason }
        }
    }
    return null
}

export class AnalyticsPiiError extends Error {
    readonly event: string
    readonly field: string
    readonly reason: PiiReason

    constructor(event: string, finding: PiiFinding) {
        super(`Analytics event "${event}" refused: ${finding.field} is ${finding.reason}`)
        this.name = 'AnalyticsPiiError'
        this.event = event
        this.field = finding.field
        this.reason = finding.reason
    }
}

/**
 * Throws `AnalyticsPiiError` unless the event is a fixed name with fixed labels and counts only.
 * The error names the field and the reason, never the value.
 */
export function assertNoPii(name: string, payload?: unknown): void {
    const finding = findPiiInEvent(name, payload)
    if (finding === null) return
    const shownName = EVENT_NAME_SHAPE.test(name) && name.length <= MAX_EVENT_NAME_LENGTH ? name : '(unnamed)'
    throw new AnalyticsPiiError(shownName, finding)
}
