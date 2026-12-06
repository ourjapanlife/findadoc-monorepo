/**
 * Fills the keys one locale file is missing with an AI translation (#372). A contributor runs it,
 * reviews the diff, and opens a pull request; the site never calls a model at runtime.
 *
 *   pnpm --filter @findadoc/web i18n:translate --locale ja            # dry run: print what it would add
 *   pnpm --filter @findadoc/web i18n:translate --locale ja --write    # write the locale file
 *
 * Only UI text from `en.json` and the glossary are sent: never directory data, names, or anything
 * a user typed. A key that already holds a translation is never sent or overwritten.
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import Anthropic from '@anthropic-ai/sdk'
import { allowedSameAsEnglishKeys } from './checkLocaleKeys.js'
import { messageMap } from './localeMessages.js'
import { acceptedTranslations, glossaryFor, keysToTranslate, mergeInEnglishOrder } from './translationPlan.js'

const I18N_DIRECTORY = path.dirname(fileURLToPath(import.meta.url))
const LOCALES_DIRECTORY = path.join(I18N_DIRECTORY, 'locales')
const MODEL = 'claude-opus-5-5'
const BATCH_SIZE = 40

/** Locale file name → the language the model writes. */
const LANGUAGE_BY_LOCALE_FILE = {
    cn: 'Simplified Chinese',
    de: 'German (informal "du")',
    fr: 'French',
    id: 'Indonesian',
    it: 'Italian',
    ja: 'Japanese (polite です/ます)',
    ko: 'Korean (polite 합니다/해요)',
    ne: 'Nepali',
    pt: 'Brazilian Portuguese',
    ru: 'Russian',
    tl: 'Filipino (Tagalog)',
    vi: 'Vietnamese'
}

const OUTPUT_FORMAT = {
    type: 'json_schema',
    schema: {
        type: 'object',
        properties: {
            translations: {
                type: 'array',
                items: {
                    type: 'object',
                    properties: { key: { type: 'string' }, text: { type: 'string' } },
                    required: ['key', 'text'],
                    additionalProperties: false
                }
            }
        },
        required: ['translations'],
        additionalProperties: false
    }
}

function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function parseArguments(argv) {
    const localeIndex = argv.indexOf('--locale')
    return { locale: localeIndex === -1 ? '' : argv[localeIndex + 1] ?? '', write: argv.includes('--write') }
}

function instructions(language, glossaryTerms) {
    const glossary = glossaryTerms
        .map(term => `- "${term.en}" = ${term.ja}. ${term.note}`)
        .join('\n')
    return [
        'You translate the user interface of Find a Doc, a directory of clinics in Japan for foreigners.',
        `Translate from English into ${language}.`,
        'Keep every {placeholder} exactly as written, and keep the same number of "|" plural forms.',
        'Write plain, friendly text a patient understands. Do not add facts, advice, or words the English lacks.',
        'Return one translation for every key you are given.',
        glossary ? `Glossary:\n${glossary}` : ''
    ].filter(Boolean).join('\n')
}

async function translateBatch(client, language, glossary, sourceByKey) {
    const texts = Object.values(sourceByKey)
    const response = await client.beta.messages.create({
        model: MODEL,
        // eslint-disable-next-line camelcase -- Messages API field name
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        // eslint-disable-next-line camelcase -- Messages API field name
        output_config: { effort: 'medium', format: OUTPUT_FORMAT },
        system: instructions(language, glossaryFor(glossary, texts)),
        messages: [{ role: 'user', content: JSON.stringify(sourceByKey, null, 2) }]
    })
    if (response.stop_reason !== 'end_turn') {
        throw new Error(`Translation stopped early (${response.stop_reason})`)
    }
    const text = response.content.filter(block => block.type === 'text').map(block => block.text).join('')
    return JSON.parse(text).translations
}

async function main() {
    const { locale, write } = parseArguments(process.argv.slice(2))
    const language = LANGUAGE_BY_LOCALE_FILE[locale]
    if (!language) {
        throw new Error(`Pass --locale with one of: ${Object.keys(LANGUAGE_BY_LOCALE_FILE).join(', ')}`)
    }

    const localeFile = path.join(LOCALES_DIRECTORY, `${locale}.json`)
    const english = readJson(path.join(LOCALES_DIRECTORY, 'en.json'))
    const target = readJson(localeFile)
    const allowlist = allowedSameAsEnglishKeys(readJson(path.join(I18N_DIRECTORY, 'sameAsEnglish.json')), `${locale}.json`)
    const glossary = readJson(path.join(I18N_DIRECTORY, 'healthGlossary.json'))
    const englishMessages = messageMap(english)
    const keys = keysToTranslate(english, target, allowlist)

    if (keys.length === 0) {
        process.stdout.write(`${locale}.json has every key.\n`)
        return
    }

    // The SDK reads ANTHROPIC_API_KEY or an `ant auth login` profile.
    const client = new Anthropic()
    const additions = {}
    const rejected = []
    for (let index = 0; index < keys.length; index += BATCH_SIZE) {
        const sourceByKey = Object.fromEntries(keys.slice(index, index + BATCH_SIZE).map(key => [key, englishMessages[key]]))
        const { accepted } = acceptedTranslations(sourceByKey, await translateBatch(client, language, glossary, sourceByKey))
        Object.assign(additions, accepted)
        // A key the model skipped, or answered with broken placeholders, stays untranslated.
        rejected.push(...Object.keys(sourceByKey).filter(key => !Object.prototype.hasOwnProperty.call(accepted, key)))
    }

    for (const [key, text] of Object.entries(additions)) {
        process.stdout.write(`${key}: ${text}\n`)
    }
    if (rejected.length) {
        process.stdout.write(`\nNot translated (placeholders or plurals did not match): ${rejected.join(', ')}\n`)
    }
    if (write) {
        const merged = mergeInEnglishOrder(english, target, additions)
        fs.writeFileSync(localeFile, `${JSON.stringify(merged, null, 2)}\n`)
        process.stdout.write(`\nWrote ${Object.keys(additions).length} keys to ${locale}.json. Review the diff.\n`)
    } else {
        process.stdout.write('\nDry run. Pass --write to update the locale file.\n')
    }
}

main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
})
