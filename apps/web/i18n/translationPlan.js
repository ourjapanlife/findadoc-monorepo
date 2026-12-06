import { interpolationTokens, messageMap } from './localeMessages.js'

const HAS_LETTER = /\p{L}/u

/**
 * Keys a locale still needs (#372): missing, or still the English sentence and not allowed to be.
 * A key that already holds a translation is reviewed text and is never offered for translation.
 */
export function keysToTranslate(english, target, allowSameAsEnglish) {
    const englishMessages = messageMap(english)
    const targetMessages = messageMap(target)
    return Object.keys(englishMessages).filter(key => {
        if (!Object.prototype.hasOwnProperty.call(targetMessages, key)) {
            return true
        }
        const source = englishMessages[key]
        return targetMessages[key] === source && HAS_LETTER.test(String(source)) && !allowSameAsEnglish.has(key)
    })
}

function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** True when `word` stands on its own in `text`: "119" does not match inside "#7119". */
function containsWord(text, word) {
    return new RegExp(`(?<![\\p{L}\\p{N}#])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, 'iu').test(text)
}

/** @typedef {{ en: string, ja: string, note: string, match?: string[] }} GlossaryTerm */

/**
 * Glossary terms whose English wording appears in the texts being translated.
 * @param {{ terms: GlossaryTerm[] }} glossary
 * @param {string[]} texts
 * @returns {GlossaryTerm[]}
 */
export function glossaryFor(glossary, texts) {
    const haystack = texts.join('\n')
    return glossary.terms.filter(term => [term.en, ...(term.match ?? [])].some(word => containsWord(haystack, word)))
}

function sameTokens(source, translated) {
    const expected = interpolationTokens(source)
    const actual = interpolationTokens(translated)
    return expected.length === actual.length && expected.every((token, index) => token === actual[index])
}

/**
 * The proposed translations the locale check would accept: a key that was asked for, with the
 * English placeholders and pipe-separated plural forms intact, and not the English sentence.
 */
export function acceptedTranslations(sourceByKey, proposed) {
    const accepted = {}
    const rejected = []
    for (const { key, text } of proposed) {
        const source = sourceByKey[key]
        if (typeof source !== 'string' || typeof text !== 'string' || !text.trim()) {
            rejected.push(key)
            continue
        }
        const samePlurals = source.split('|').length === text.split('|').length
        if (!sameTokens(source, text) || !samePlurals || text === source) {
            rejected.push(key)
            continue
        }
        accepted[key] = text
    }
    return { accepted, rejected }
}

function setPath(target, dottedKey, value) {
    const parts = dottedKey.split('.')
    let node = target
    for (const part of parts.slice(0, -1)) {
        if (typeof node[part] !== 'object' || node[part] === null) {
            node[part] = {}
        }
        node = node[part]
    }
    node[parts[parts.length - 1]] = value
}

function readPath(source, dottedKey) {
    return dottedKey.split('.').reduce((node, part) => (node === undefined ? undefined : node[part]), source)
}

/** The locale with the new translations added, its keys in `en.json` order. */
export function mergeInEnglishOrder(english, target, additions) {
    const merged = {}
    for (const key of Object.keys(messageMap(english))) {
        const value = Object.prototype.hasOwnProperty.call(additions, key) ? additions[key] : readPath(target, key)
        if (value !== undefined) {
            setPath(merged, key, value)
        }
    }
    return merged
}
