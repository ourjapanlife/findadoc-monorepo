import { describe, expect, it } from 'vitest'
import { localeCollator, sortByDisplayText } from '@findadoc/web-base/utils/localeCollator'

const labels = (options: { displayText: string }[]) => options.map(option => option.displayText)

describe('sortByDisplayText', () => {
    it('sorts English labels alphabetically, ignoring case', () => {
        const options = [{ displayText: 'Surgery' }, { displayText: 'family medicine' }, { displayText: 'Dentistry' }]

        expect(labels(sortByDisplayText(options, 'en_US'))).toEqual(['Dentistry', 'family medicine', 'Surgery'])
    })

    it('sorts Japanese kana labels in gojūon order', () => {
        const options = [{ displayText: 'リハビリテーション科' }, { displayText: 'アレルギー科' }, { displayText: 'ペインクリニック' }]

        expect(labels(sortByDisplayText(options, 'ja_JP')))
            .toEqual(['アレルギー科', 'ペインクリニック', 'リハビリテーション科'])
    })

    it('sorts French labels with accents next to their base letter', () => {
        const options = [{ displayText: 'Urologie' }, { displayText: 'Équipe' }, { displayText: 'Dermatologie' }]

        expect(labels(sortByDisplayText(options, 'fr_FR'))).toEqual(['Dermatologie', 'Équipe', 'Urologie'])
    })

    it('leaves the input list in its order', () => {
        const options = [{ displayText: 'B' }, { displayText: 'A' }]

        sortByDisplayText(options, 'en_US')

        expect(labels(options)).toEqual(['B', 'A'])
    })
})

describe('localeCollator', () => {
    it('accepts our underscore locale codes instead of throwing', () => {
        expect(() => localeCollator('ja_JP').compare('a', 'b')).not.toThrow()
        expect(localeCollator('ja_JP').resolvedOptions().locale).toMatch(/^ja/)
    })

    it('falls back to the default locale for a tag it cannot use', () => {
        expect(() => localeCollator('not a locale').compare('a', 'b')).not.toThrow()
    })
})
