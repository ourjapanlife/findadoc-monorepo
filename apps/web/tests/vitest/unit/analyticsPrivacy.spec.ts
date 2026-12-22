/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    AnalyticsPiiError,
    LISTING_COUNT_CAP,
    MAX_EVENT_PROPERTIES,
    PII_REASON,
    assertNoPii,
    findPiiInEvent,
    findPiiInKey,
    findPiiInValue
} from '@/utils/analyticsPrivacy'
import { eventCatalog } from '@/utils/analyticsEvents'

/*
 * Fake values only. Each one is the shape of a kind of personal data that GDPR or APPI covers,
 * or that this site treats as special care-required (health, insurance, location).
 */
const PERSONAL_VALUES: readonly [string, unknown][] = [
    ['email', 'person@example.com'],
    ['email with plus', 'a+b@example.co.jp'],
    ['japanese mobile', '090-1234-5678'],
    ['japanese landline without dashes', '0312345678'],
    ['international phone', '+81 3 1234 5678'],
    ['phone in brackets', '(03) 1234-5678'],
    ['full-width phone', '０９０−１２３４−５６７８'],
    ['postal code', '150-0001'],
    ['postal code with mark', '〒150-0001'],
    ['web address', 'https://clinic.example/patient/1'],
    ['bare domain', 'clinic.example.com'],
    ['www address', 'www.example'],
    ['data url', 'data:text/plain,hi'],
    ['ipv4', '192.0.2.10'],
    ['ipv6', '2001:db8::1'],
    ['uuid', '3f1c9a4e-7b2d-4c8f-9e1a-6d5b4c3a2f10'],
    ['jwt', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl'],
    ['hex token', 'a3f9c2e81b7d4f60'],
    ['opaque token', 'Zk3mQ9xPl2RtY8vWn4BcHs7JdKe'],
    ['iso date of birth', '1990-04-01'],
    ['slashed date', '01/04/1990'],
    ['year of birth', 'born-1990'],
    ['my number', '123456789012'],
    ['card number', '4111111111111111'],
    ['record id', 'facility-48213'],
    ['kanji name', '山田太郎'],
    ['katakana name', 'ヤマダタロウ'],
    ['romaji full name', 'Taro Yamada'],
    ['dotted name', 'taro.yamada'],
    ['capitalised name', 'Yamada'],
    ['address', '1-2-3 Shibuya'],
    ['kanji address', '東京都渋谷区神南1-2-3'],
    ['free text', 'my child has a fever'],
    ['newline', 'line\nbreak'],
    ['accented name', 'josé'],
    ['emoji', 'ok👍'],
    ['empty string', ''],
    ['long label', 'a'.repeat(33)],
    ['latitude', 35.6595],
    ['negative number', -1],
    ['count above cap', LISTING_COUNT_CAP + 1],
    ['not a number', Number.NaN],
    ['infinity', Number.POSITIVE_INFINITY],
    ['boolean', true],
    ['null', null],
    ['array', ['yes']],
    ['object', { name: 'x' }],
    ['date object', new Date(0)]
]

describe('findPiiInValue', () => {
    it.each(PERSONAL_VALUES)('refuses a %s', (_label, value) => {
        expect(findPiiInValue(value)).not.to.equal(null)
    })

    it('names the kind of personal data it found', () => {
        expect(findPiiInValue('person@example.com')).to.equal(PII_REASON.EMAIL)
        expect(findPiiInValue('090-1234-5678')).to.equal(PII_REASON.PHONE)
        expect(findPiiInValue('150-0001')).to.equal(PII_REASON.POSTAL_CODE)
        expect(findPiiInValue('https://clinic.example')).to.equal(PII_REASON.URL)
        expect(findPiiInValue('192.0.2.10')).to.equal(PII_REASON.IP_ADDRESS)
        expect(findPiiInValue('3f1c9a4e-7b2d-4c8f-9e1a-6d5b4c3a2f10')).to.equal(PII_REASON.UUID)
        expect(findPiiInValue('1990-04-01')).to.equal(PII_REASON.DATE)
        expect(findPiiInValue('facility-48213')).to.equal(PII_REASON.LONG_NUMBER)
        expect(findPiiInValue('山田太郎')).to.equal(PII_REASON.NON_ASCII)
        expect(findPiiInValue('Taro Yamada')).to.equal(PII_REASON.WHITESPACE)
        expect(findPiiInValue('Yamada')).to.equal(PII_REASON.NOT_A_LABEL)
        expect(findPiiInValue(35.6595)).to.equal(PII_REASON.NOT_A_COUNT)
        expect(findPiiInValue(true)).to.equal(PII_REASON.VALUE_TYPE)
    })

    it('accepts short lowercase labels and listing counts', () => {
        for (const value of ['yes', 'no', 'self-pay', 'credit-card', 'filter_sheet', 'ja', 0, 25, LISTING_COUNT_CAP]) {
            expect(findPiiInValue(value), String(value)).to.equal(null)
        }
    })
})

describe('findPiiInKey', () => {
    it('refuses keys that name a personal field', () => {
        for (const key of [
            'name', 'email', 'phone', 'address', 'postal_code', 'date_of_birth', 'age', 'ip', 'user_id',
            'facility_id', 'query', 'search_text', 'free_text', 'lat', 'longitude', 'location', 'url',
            'my_number', 'card_number', 'diagnosis', 'symptoms', 'session'
        ]) {
            expect(findPiiInKey(key), key).to.equal(PII_REASON.PERSONAL_KEY)
        }
    })

    it('refuses keys that are not short snake_case words', () => {
        for (const key of ['facilityName', 'has-phone', 'Phone', 'has phone', '_private', 'a1', '', 'x'.repeat(33)]) {
            expect(findPiiInKey(key), key).to.equal(PII_REASON.KEY_SHAPE)
        }
    })
})

// Umami property names, built as strings so the camelcase rule stays on for the rest of the file.
const HAS_PHONE = 'has_phone'
const HAS_EMAIL = 'has_email'
const WRONG_CONTACT = 'wrong_contact'

describe('flag keys', () => {
    it('may name a personal field only when the value is yes or no', () => {
        expect(findPiiInEvent('Clinic viewed', { [HAS_PHONE]: 'yes', [HAS_EMAIL]: 'no' })).to.equal(null)
        expect(findPiiInEvent('Correction submitted', { [WRONG_CONTACT]: 'yes' })).to.equal(null)
        expect(findPiiInEvent('Clinic viewed', { [HAS_PHONE]: '090-1234-5678' })?.reason)
            .to.equal(PII_REASON.FLAG_NOT_YES_NO)
        expect(findPiiInEvent('Clinic viewed', { [HAS_PHONE]: 'maybe' })?.reason).to.equal(PII_REASON.FLAG_NOT_YES_NO)
        expect(findPiiInEvent('Clinic viewed', { [HAS_PHONE]: 1 })?.reason).to.equal(PII_REASON.FLAG_NOT_YES_NO)
    })
})

describe('assertNoPii', () => {
    it('passes a fixed name with labels and counts', () => {
        expect(() => assertNoPii('Filter clicked', {
            filter: 'payment',
            value: 'credit-card',
            action: 'set',
            from: 'filter_sheet'
        })).not.to.throw()
        expect(() => assertNoPii('Load more results', { shown: 25, total: 40 })).not.to.throw()
        expect(() => assertNoPii('Search failed')).not.to.throw()
    })

    it('throws for a personal value and does not repeat it in the message', () => {
        let thrown: unknown
        try {
            assertNoPii('Call clicked', { surface: 'person@example.com' })
        } catch (error) {
            thrown = error
        }
        expect(thrown).to.be.instanceOf(AnalyticsPiiError)
        const error = thrown as AnalyticsPiiError
        expect(error.field).to.equal('surface')
        expect(error.reason).to.equal(PII_REASON.EMAIL)
        expect(error.message).not.to.include('person@example.com')
        expect(error.message).not.to.include('example')
    })

    it('does not repeat a refused key or event name either', () => {
        let thrown: unknown
        try {
            assertNoPii('Taro Yamada 090-1234-5678', {})
        } catch (error) {
            thrown = error
        }
        expect((thrown as Error).message).not.to.include('Yamada')

        expect(findPiiInEvent('Call clicked', { 'person@example.com': 'yes' }))
            .to.deep.equal({ field: '(key)', reason: PII_REASON.KEY_SHAPE })
    })

    it('throws for a payload that is not a small plain object', () => {
        expect(() => assertNoPii('Call clicked', ['clinic'])).to.throw(AnalyticsPiiError)
        expect(() => assertNoPii('Call clicked', new Map([['surface', 'clinic']]))).to.throw(AnalyticsPiiError)
        const wide = Object.fromEntries(Array.from({ length: MAX_EVENT_PROPERTIES + 1 }, (_, index) =>
            [`flag_${'abcdefghijklmnopqrstuvwxyz'[index]}`, 'yes']))
        expect(findPiiInEvent('Filters changed', wide)?.reason).to.equal(PII_REASON.TOO_MANY_PROPERTIES)
    })

    it('throws for an event name that is not a short fixed phrase', () => {
        for (const name of ['Viewed person@example.com', 'Clinic 12345', '診療所', 'clicked', 'A'.repeat(41)]) {
            expect(() => assertNoPii(name), name).to.throw(AnalyticsPiiError)
        }
    })

    it.each(PERSONAL_VALUES)('throws for a %s in an allowed key', (_label, value) => {
        expect(() => assertNoPii('Call clicked', { surface: value })).to.throw(AnalyticsPiiError)
    })
})

/*
 * The catalog is the allowlist track() sends from. If anyone adds a value or key that is not a
 * fixed label, this fails before it ships, not after it is in Umami.
 */
describe('event catalog', () => {
    const events = Object.entries(eventCatalog as Record<string, Record<string, readonly string[] | 'count'> | null>)

    it.each(events)('%s carries only fixed labels and counts', (name, spec) => {
        if (spec === null) {
            expect(() => assertNoPii(name)).not.to.throw()
            return
        }
        for (const [key, field] of Object.entries(spec)) {
            const values = field === 'count' ? [0, LISTING_COUNT_CAP] : field
            for (const value of values) {
                expect(() => assertNoPii(name, { [key]: value }), `${name}.${key}=${String(value)}`).not.to.throw()
            }
        }
    })
})
