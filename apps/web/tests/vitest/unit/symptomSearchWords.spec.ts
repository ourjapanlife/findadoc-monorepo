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

// Each locale runs every search word through careSearch, which is slow on a loaded CI runner.
const EVERY_WORD_TIMEOUT_MS = 30_000

describe('symptomSearchWords in every locale', () => {
    it('reads all 13 locale files', () => {
        expect(Object.keys(LOCALES)).toHaveLength(13)
    })

    for (const [code, messages] of Object.entries(LOCALES)) {
        const choices = choicesFor(messages)

        it(`${code}: has words for every symptom`, () => {
            for (const { key } of SYMPTOMS) {
                expect(splitSearchWords(messages.symptomSearchWords[key] ?? '').length, key).toBeGreaterThan(0)
            }
        })

        it(`${code}: every crisis word opens the crisis notice`, () => {
            for (const word of splitSearchWords(messages.symptomSearchWords.suicidalThoughts ?? '')) {
                expect(careSearch(word, choices, [], () => '').crisis, word).toBe(true)
            }
        }, EVERY_WORD_TIMEOUT_MS)

        it(`${code}: every emergency word opens the 119 / #7119 notice`, () => {
            for (const { key } of SYMPTOMS.filter(entry => entry.emergency)) {
                for (const word of splitSearchWords(messages.symptomSearchWords[key] ?? '')) {
                    expect(careSearch(word, choices, [], () => '').emergency, `${key}: ${word}`).toBe(true)
                }
            }
        }, EVERY_WORD_TIMEOUT_MS)

        it(`${code}: no word for an ordinary symptom raises a notice`, () => {
            for (const { key } of SYMPTOMS.filter(entry => !entry.emergency && !entry.crisis)) {
                for (const word of splitSearchWords(messages.symptomSearchWords[key] ?? '')) {
                    const result = careSearch(word, choices, [], () => '')
                    expect(result.emergency || result.crisis, `${key}: ${word}`).toBe(false)
                }
            }
        }, EVERY_WORD_TIMEOUT_MS)
    }
})

describe('phrases that once raised the wrong notice, or none', () => {
    const search = (code: string, text: string) => {
        const messages = LOCALES[code]
        if (!messages) throw new Error(`no locale ${code}`)
        return careSearch(text, choicesFor(messages), [], () => '')
    }
    const keys = (code: string, text: string) => search(code, text).suggestions
        .flatMap(suggestion => (suggestion.kind === 'specialty' && suggestion.symptom ? [suggestion.symptom.key] : []))

    it('keeps physical pain and accidents out of the crisis notice', () => {
        expect(search('de', 'Kopfschmerzen die mir wehtun').crisis).toBe(false)
        expect(search('it', 'mi taglio il dito').crisis).toBe(false)
        expect(search('en', 'I hurt myself skiing').crisis).toBe(false)
        const crisis: [string, string][] = [
            ['de', 'Suizid'],
            ['de', 'Selbstverletzung'],
            ['it', 'tagliarmi le vene'],
            ['en', 'I want to hurt myself']
        ]
        for (const [code, text] of crisis) {
            expect(search(code, text).crisis, text).toBe(true)
        }
    })

    it('tells a Vietnamese tone apart when it is typed, and stays safe when it is not', () => {
        // "từ từ" (gradually) and "tự tử" (suicide) fold to the same letters without their tones.
        expect(search('vi', 'đau đầu tăng từ từ').crisis).toBe(false)
        expect(search('vi', 'tôi muốn tự tử').crisis).toBe(true)
        expect(search('vi', 'tu tu').crisis).toBe(true)
    })

    it('finds a word inside a Chinese sentence', () => {
        expect(keys('cn', '我很累')).toContain('fatigue')
    })

    it('finds Nepali spelled with either nasal mark', () => {
        expect(keys('ne', 'रिंगटा लाग्यो')).toContain('dizziness')
        expect(keys('ne', 'रिँगटा लाग्यो')).toContain('dizziness')
        expect(keys('ne', 'थाकें')).toContain('fatigue')
        expect(keys('ne', 'थाकेँ')).toContain('fatigue')
    })
})
