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
    /** Has letters outside ASCII (Japanese, Chinese, Korean...), which have no spaces between words. */
    readonly wide: boolean
}

function stripAccents(value: string): string {
    return value.normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFC')
}

function foldedWords(value: string): string[] {
    return stripAccents(value.normalize('NFKC').toLowerCase()).split(/[^\p{Letter}\p{Number}]+/u).filter(Boolean)
}

export function prepareText(value: string): PreparedText {
    const words = foldedWords(value)
    const folded = words.join('')
    return { folded, words, wide: /[^\p{ASCII}]/u.test(folded) }
}

/** How many typos a word of this length may have: none under 4 letters, one up to 7, then two. */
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
    const budget = typoBudget(typed.length)
    // A short name ("ent") is one edit from too many words ("dent") to forgive a typo in it.
    if (budget === 0 || word.length < 4) return typed === word
    // Compare with the name word cut near the typed length, so a half-typed word with a typo still counts.
    for (const length of [typed.length - 1, typed.length, typed.length + 1]) {
        if (length > 0 && length <= word.length && editDistance(typed, word.slice(0, length)) <= budget) return true
    }
    return false
}

/** Whether the name's words appear in order in the typed words, each exactly or with a typo. */
function wordsInside(nameWords: readonly string[], typedWords: readonly string[], allowTypos: boolean): boolean {
    if (!nameWords.length || nameWords.length > typedWords.length) return false
    for (let start = 0; start + nameWords.length <= typedWords.length; start++) {
        const found = nameWords.every((word, offset) => {
            const typed = typedWords[start + offset] ?? ''
            return typed === word || (allowTypos && word.length >= 4 && typoBudget(word.length) > 0
              && editDistance(typed, word) <= typoBudget(word.length))
        })
        if (found) return true
    }
    return false
}

function rankOne(name: string, text: PreparedText): number | undefined {
    const words = foldedWords(name)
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
