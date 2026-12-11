import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Specialty } from '@findadoc/graphql'
import { SYMPTOMS } from '@findadoc/utils'
import { careSearch, splitSearchWords, type CareSearchChoices } from '~/utils/careSearch'

type LocaleWords = { symptoms: Record<string, string>, symptomSearchWords: Record<string, string> }

// Read as text: the i18n plugin compiles imported locale files into message functions.
const LOCALE_DIRECTORY = join(process.cwd(), 'i18n', 'locales')
const LOCALES = Object.fromEntries(readdirSync(LOCALE_DIRECTORY).filter(file => file.endsWith('.json'))
    .map(file => [file.replace('.json', ''), JSON.parse(readFileSync(join(LOCALE_DIRECTORY, file), 'utf8')) as LocaleWords]))

function choicesFor(messages: LocaleWords): CareSearchChoices {
    return {
        areas: [],
        specialties: Object.values(Specialty).map(code => ({ code, label: code })),
        services: [],
        symptomLabel: key => messages.symptoms[key] ?? key,
        symptomWords: key => splitSearchWords(messages.symptomSearchWords[key] ?? '')
    }
}

describe('symptomSearchWords in every locale', () => {
    it('reads all 13 locale files', () => {
        expect(Object.keys(LOCALES)).toHaveLength(13)
    })

    for (const [code, messages] of Object.entries(LOCALES)) {
        it(`${code}: has words for every symptom`, () => {
            for (const { key } of SYMPTOMS) {
                expect(splitSearchWords(messages.symptomSearchWords[key] ?? '').length, key).toBeGreaterThan(0)
            }
        })

        it(`${code}: every crisis word opens the crisis notice`, () => {
            for (const word of splitSearchWords(messages.symptomSearchWords.suicidalThoughts ?? '')) {
                expect(careSearch(word, choicesFor(messages), [], () => '').crisis, word).toBe(true)
            }
        })

        it(`${code}: every emergency word opens the 119 / #7119 notice`, () => {
            for (const { key } of SYMPTOMS.filter(entry => entry.emergency)) {
                for (const word of splitSearchWords(messages.symptomSearchWords[key] ?? '')) {
                    expect(careSearch(word, choicesFor(messages), [], () => '').emergency, `${key}: ${word}`).toBe(true)
                }
            }
        })

        it(`${code}: no word for an ordinary symptom raises a notice`, () => {
            for (const { key } of SYMPTOMS.filter(entry => !entry.emergency && !entry.crisis)) {
                for (const word of splitSearchWords(messages.symptomSearchWords[key] ?? '')) {
                    const result = careSearch(word, choicesFor(messages), [], () => '')
                    expect(result.emergency || result.crisis, `${key}: ${word}`).toBe(false)
                }
            }
        })
    }
})
