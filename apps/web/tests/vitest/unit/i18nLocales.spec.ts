import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from 'chai'
import i18nLocales from '@findadoc/web-base/i18n/localeList'
import {
    allowedSameAsEnglishKeys,
    i18nDirectoryProblems,
    overlappingGroups
} from '@findadoc/web-base/i18n/checkLocaleKeys.js'
import { duplicateMessageKeys, localeMessageProblems } from '@findadoc/web-base/i18n/localeMessages.js'

const i18nDir = join(dirname(fileURLToPath(import.meta.url)), '../../../i18n')
const layerI18nDir = join(dirname(fileURLToPath(import.meta.url)), '../../../../../packages/web-base/i18n')

describe('site UI locales', () => {
    it('lists English, then Japanese, then locales by foreign-resident population', () => {
        const codes = i18nLocales.map(locale => locale.code)

        expect(codes[0]).to.equal('en-US')
        expect(codes).to.deep.equal([
            'en-US',
            'ja-JP',
            'zh-CN',
            'vi-VN',
            'ko-KR',
            'tl-PH',
            'ne-NP',
            'id-ID',
            'pt-BR',
            'fr-FR',
            'ru-RU',
            'de-DE',
            'it-IT'
        ])
        expect(i18nLocales.find(locale => locale.code === 'ko-KR')?.file).to.equal('ko.json')
        for (const locale of i18nLocales) {
            expect(locale.language, locale.code).to.equal(locale.code)
        }
    })

    it('fails when a locale is missing a key, drops a placeholder, or copies the English sentence', () => {
        expect(localeMessageProblems(
            { greet: 'Hello {name}' },
            { greet: 'Hello' },
            new Set()
        )).to.deep.equal(['greet: placeholders must match English ({name})'])

        expect(localeMessageProblems(
            { greet: 'Hello' },
            {},
            new Set()
        )).to.deep.equal(['greet: missing'])

        expect(localeMessageProblems(
            { greet: 'Hello' },
            { greet: 'Hello' },
            new Set()
        )).to.deep.equal(['greet: still the English sentence'])

        expect(localeMessageProblems(
            { search: 'Search for existing Facility' },
            { search: 'Search for  existing facility' },
            new Set()
        )).to.deep.equal(['search: still the English sentence'])

        expect(localeMessageProblems(
            { clinics: 'No clinics | 1 clinic | {n} clinics' },
            { clinics: 'Нет клиник | {n} клиника | {n} клиники | {n} клиник' },
            new Set()
        )).to.deep.equal([])

        expect(localeMessageProblems(
            { optional: 'Optional' },
            { optional: ' Необязательно ' },
            new Set()
        )).to.deep.equal(['optional: leading or trailing whitespace not in English'])

        expect(localeMessageProblems(
            { brand: 'Find a Doc', empty: '—' },
            { brand: 'Find a Doc', empty: '—' },
            new Set(['brand'])
        )).to.deep.equal([])
    })

    it('finds a key repeated in the same object, at any depth', () => {
        const text = '{ "a": { "x": "1", "y": "2", "x": "3" }, "b": { "x": "1" }, "c": "\\"x\\"", "c": "4" }'

        expect(duplicateMessageKeys(text)).to.deep.equal(['a.x', 'c'])
        expect(duplicateMessageKeys('{ "a": { "x": "1" }, "b": { "x": "1" } }')).to.deep.equal([])
    })

    it('keeps every locale file in the layer and the site aligned with English', () => {
        const problems = i18nDirectoryProblems([layerI18nDir, i18nDir])

        expect(problems, problems.slice(0, 12).join('\n')).to.deep.equal([])
    })

    it('lets the brand name stay English in every locale', () => {
        const allowlist = JSON.parse(readFileSync(join(layerI18nDir, 'sameAsEnglish.json'), 'utf8')) as {
            all?: string[]
        }

        expect(allowedSameAsEnglishKeys(allowlist, 'ja.json').has('common.siteName')).to.equal(true)
    })

    it('keeps each message group in either the layer or the site, not both', () => {
        expect(overlappingGroups([layerI18nDir, i18nDir])).to.deep.equal([])
        expect(overlappingGroups([layerI18nDir, layerI18nDir])).to.include(
            `en.json: common: defined in ${layerI18nDir} and ${layerI18nDir}`
        )
    })

    it('ships a JSON file in the layer and the site for every registered locale', () => {
        for (const directory of [layerI18nDir, i18nDir]) {
            const files = new Set(readdirSync(join(directory, 'locales')).filter(name => name.endsWith('.json')))

            for (const locale of i18nLocales) {
                const configuredFile = locale.file
                if (configuredFile === undefined) {
                    throw new Error(`Locale ${locale.code} has no file`)
                }

                const filename = typeof configuredFile === 'string' ? configuredFile : configuredFile.path
                expect(files.has(filename), `${directory}: ${filename}`).to.equal(true)
            }
        }
    })
})
