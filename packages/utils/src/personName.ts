import { Locale } from '@findadoc/graphql'
import { hasJapaneseCharacters, hasLatinCharacters } from './string.js'

/** A free-text name read into the two name locales a professional has. */
export type SplitPersonName = {
    locale: Locale.EnUs | Locale.JaJp
    firstName: string
    middleName?: string
    lastName: string
}

const LEADING_TITLE = /^(?:dr\.?|doctor)\s+/i
const JAPANESE_HONORIFIC = /(?:先生|医師|様|さん)$/u
/** Degrees and credentials people write after a name. Such a part is not a name. */
const CREDENTIALS = new Set([
    'md', 'do', 'phd', 'dds', 'dmd', 'mph', 'dsc', 'mbbs', 'mbchb', 'rn', 'dvm', 'edd', 'dsw', 'msc', 'facp', 'facs',
    'jr', 'sr', 'iii'
])

/** A part that is a credential or carries a dot (`Dr.Hanako`, `Q.`) leaves the split to the moderator. */
function isUncertainPart(part: string): boolean {
    return part.includes('.') || CREDENTIALS.has(part.toLowerCase())
}

/** Collapses every space, the full-width one included, and drops a title or honorific. */
function cleanName(raw: string): string {
    return raw
        .replace(/[\s　]+/gu, ' ')
        .trim()
        .replace(LEADING_TITLE, '')
        .replace(JAPANESE_HONORIFIC, '')
        .trim()
}

function splitLatin(text: string): SplitPersonName | null {
    if (text.split(/[\s,]+/u).some(isUncertainPart)) {
        return null
    }
    const comma = text.split(',').map(part => part.trim())
    // "Tanaka, Hanako" is family name first.
    if (comma.length === 2 && comma[0] && comma[1]) {
        const given = comma[1].split(' ')
        if (comma[0].includes(' ') || given.length > 2) {
            return null
        }
        return {
            locale: Locale.EnUs,
            firstName: given[0] ?? '',
            ...(given.length === 2 ? { middleName: given[1] ?? '' } : {}),
            lastName: comma[0]
        }
    }
    if (comma.length > 1) {
        return null
    }
    const parts = text.split(' ')
    if (parts.length < 2 || parts.length > 3) {
        return null
    }
    return {
        locale: Locale.EnUs,
        firstName: parts[0] ?? '',
        ...(parts.length === 3 ? { middleName: parts[1] ?? '' } : {}),
        lastName: parts[parts.length - 1] ?? ''
    }
}

function splitJapanese(text: string): SplitPersonName | null {
    const parts = text.split(' ')
    // Without a space there is no telling where the family name ends. A guess would be wrong too often.
    if (parts.length < 2 || parts.length > 3) {
        return null
    }
    // Japanese is written family name first: 田中 花子.
    return { locale: Locale.JaJp, lastName: parts[0] ?? '', firstName: parts.slice(1).join('・') }
}

/**
 * Reads a submitter's one-line name. The script picks the locale: Latin is romaji (`en_US`), kana
 * or kanji is Japanese (`ja_JP`). Returns null when the name mixes scripts, has no space to split
 * on, has too many parts, or carries a credential or a dot, so the moderator fills it in instead of
 * fixing a wrong guess.
 */
export function splitPersonName(raw: string): SplitPersonName | null {
    const text = cleanName(raw)
    const japanese = hasJapaneseCharacters(text)
    const latin = hasLatinCharacters(text)
    if (japanese === latin) {
        return null
    }
    return japanese ? splitJapanese(text) : splitLatin(text)
}
