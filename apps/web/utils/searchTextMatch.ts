/**
 * Matching typed text against a list of names, for the search box. Plain string work in the browser: no
 * dictionary, no request. It forgives width, case, accents, punctuation, a typo or two, and words around
 * the name ("I have a fever" finds "fever").
 */

/** How well a name matched. Lower is better. */
export const MATCH_RANK = {
    /** The name starts with the text: "derm" → "Dermatologist". */
    START: 0,
    /** A later word starts with it: "ent" → "ENT Specialist", or any part of a Japanese name. */
    WORD: 1,
    /** The name is inside the text: "I have a fever" → "fever". */
    PHRASE: 2,
    /** The same, with a typo: "dermatolgist", "i have a fevr". */
    TYPO: 3
} as const

export type PreparedText = {
    /** Folded, with no spaces or punctuation. */
    readonly folded: string
    /** Folded words. */
    readonly words: readonly string[]
    /** Japanese, Chinese, or Korean, where a word can sit inside a longer run with no space. */
    readonly wide: boolean
    /** Latin accents and tone marks kept, so names are folded the same way. */
    readonly accents: boolean
}

function stripAccents(value: string): string {
    return value.normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFC')
}

// Marks stay: Devanagari vowel signs tell words apart (छाता, umbrella; छाती, chest). Latin accents are gone
// already, unless they are kept on purpose.
function foldedWords(value: string, keepAccents = false): string[] {
    const lower = value.normalize('NFKC').toLowerCase()
    return (keepAccents ? lower : stripAccents(lower))
        .split(/[^\p{Letter}\p{Mark}\p{Number}]+/u)
        .filter(Boolean)
}

const UNSPACED_SCRIPT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

/**
 * The text folded for matching. With `keepAccents`, Latin accents and Vietnamese tones stay, so "từ từ"
 * (gradually) and "tự tử" (suicide) stay apart; names are then folded the same way.
 */
export function prepareText(value: string, keepAccents = false): PreparedText {
    const words = foldedWords(value, keepAccents)
    const folded = words.join('')
    return { folded, words, wide: UNSPACED_SCRIPT.test(folded), accents: keepAccents }
}

/** Letters in a word, not counting vowel signs and other marks: छाती is two. */
function letterCount(word: string): number {
    return word.replace(/\p{Mark}/gu, '').length
}

/** How many typos a word of this many letters may have: none under 4, one up to 7, then two. */
function typoBudget(length: number): number {
    if (length < 4) return 0
    return length <= 7 ? 1 : 2
}

/** Edit distance with swapped neighbours counted once (optimal string alignment). */
export function editDistance(a: string, b: string): number {
    const rows = a.length + 1
    const cols = b.length + 1
    const table: number[][] = Array.from({ length: rows }, (_, i) =>
        Array.from({ length: cols }, (__, j) => (i === 0 ? j : j === 0 ? i : 0)))
    for (let i = 1; i < rows; i++) {
        for (let j = 1; j < cols; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            const row = table[i] as number[]
            const above = table[i - 1] as number[]
            let best = Math.min((above[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (above[j - 1] ?? 0) + cost)
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                best = Math.min(best, ((table[i - 2] as number[])[j - 2] ?? 0) + 1)
            }
            row[j] = best
        }
    }
    return (table[rows - 1] as number[])[cols - 1] ?? 0
}

/** Whether a typed word is a name word, or the start of one, with at most its typo budget. */
function closeTo(typed: string, word: string): boolean {
    const budget = typoBudget(letterCount(typed))
    // A short name ("ent") is one edit from too many words ("dent") to forgive a typo in it.
    if (budget === 0 || letterCount(word) < 4) return typed === word
    // Compare with the name word cut near the typed length, so a half-typed word with a typo still counts.
    for (const length of [typed.length - 1, typed.length, typed.length + 1]) {
        if (length > 0 && length <= word.length && editDistance(typed, word.slice(0, length)) <= budget) return true
    }
    return false
}

/** The most typed words allowed between two words of a name: "chest really hurts" finds "chest hurts". */
const MAX_WORDS_BETWEEN = 1

function sameWord(typed: string, word: string, allowTypos: boolean): boolean {
    if (typed === word) return true
    // A short typed word ("ash") is one edit from too many words ("rash") to forgive.
    return allowTypos && letterCount(typed) >= 4 && letterCount(word) >= 4
      && editDistance(typed, word) <= typoBudget(letterCount(word))
}

/** Where the rest of the name's words follow `from` in order, with at most one other word between each. */
function restFollows(nameWords: readonly string[], typedWords: readonly string[], from: number, allowTypos: boolean) {
    let at = from
    for (const word of nameWords.slice(1)) {
        let next = -1
        for (let index = at + 1; index <= at + 1 + MAX_WORDS_BETWEEN && index < typedWords.length; index++) {
            if (sameWord(typedWords[index] ?? '', word, allowTypos)) {
                next = index
                break
            }
        }
        if (next === -1) return false
        at = next
    }
    return true
}

/** Whether the name's words appear in order in the typed words, each exactly or with a typo. */
function wordsInside(nameWords: readonly string[], typedWords: readonly string[], allowTypos: boolean): boolean {
    const first = nameWords[0]
    if (first === undefined || nameWords.length > typedWords.length) return false
    return typedWords.some((typed, start) => sameWord(typed, first, allowTypos)
      && restFollows(nameWords, typedWords, start, allowTypos))
}

function rankOne(name: string, text: PreparedText): number | undefined {
    const words = foldedWords(name, text.accents)
    const folded = words.join('')
    if (!folded) return undefined
    if (folded.startsWith(text.folded)) return MATCH_RANK.START
    const laterWord = words.some((_, index) => index > 0 && words.slice(index).join('').startsWith(text.folded))
    if (laterWord || (text.wide && folded.includes(text.folded))) return MATCH_RANK.WORD
    // A name inside a longer text: whole words in a spaced language, any part in Japanese or Chinese.
    const inside = text.wide
        ? folded.length >= 2 && text.folded.includes(folded)
        : folded.length >= 3 && wordsInside(words, text.words, false)
    if (inside) return MATCH_RANK.PHRASE
    if (text.wide) return undefined
    // Word by word: "entspecialist" run together would start one edit from "dent".
    const typo = words.some(word => closeTo(text.folded, word)) || wordsInside(words, text.words, true)
    return typo ? MATCH_RANK.TYPO : undefined
}

/** The best rank any of the names gets for the text, or undefined when none matches. */
export function matchRank(names: readonly string[], text: PreparedText): number | undefined {
    let best: number | undefined
    for (const name of names) {
        const rank = rankOne(name, text)
        if (rank === MATCH_RANK.START) return rank
        if (rank !== undefined && (best === undefined || rank < best)) best = rank
    }
    return best
}
