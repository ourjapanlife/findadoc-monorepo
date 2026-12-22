import { localeDisplayOptions } from '@findadoc/web-base/stores/localeStore'

const KNOWN_LANGUAGE_CODES = new Set<string>(localeDisplayOptions.map(option => option.code))

/**
 * A language's name in the reader's own language: `en_US`, `en-US`, or `en` read
 * as "English" on the English site and "英語" on the Japanese one. Only the
 * language subtag is named, so a region does not turn English into "American English".
 */
const displayNamesCache = new Map<string, Intl.DisplayNames>()

/**
 * Endonyms for languages the browser's ICU data may not name. Chromium has no
 * Nepali names, so a Nepali page would otherwise list every language in English.
 */
const ENDONYMS: Record<string, string> = {
    ne: 'नेपाली'
}

function hasLocaleData(uiLocale: string): boolean {
    try {
        return Intl.DisplayNames.supportedLocalesOf([uiLocale]).length > 0
    } catch {
        return false
    }
}

function displayNames(uiLocale: string): Intl.DisplayNames | undefined {
    const key = uiLocale.replace('_', '-') || 'en'
    const cached = displayNamesCache.get(key)
    if (cached !== undefined) {
        return cached
    }
    try {
        const names = new Intl.DisplayNames([key, 'en'], { type: 'language' })
        displayNamesCache.set(key, names)
        return names
    } catch {
        return undefined
    }
}

export function languageName(code: string, uiLocale: string): string {
    const parts = code.replace('_', '-').split('-')
    const language = parts[0] ?? ''
    // Chinese in Hong Kong is written in traditional characters; keep the region so it reads differently.
    const subtag = language === 'zh' && parts[1] === 'HK' ? 'zh-Hant' : language
    if (subtag === '' || subtag === 'und') {
        return code
    }
    // A reader whose language the browser cannot name in sees each language in its own
    // name ("中文", "Tiếng Việt") rather than in English.
    const readerLocale = uiLocale.replace('_', '-') || 'en'
    const namingLocale = hasLocaleData(readerLocale) ? readerLocale : subtag
    if (namingLocale === subtag && ENDONYMS[subtag] !== undefined) {
        return ENDONYMS[subtag]
    }
    try {
        return displayNames(namingLocale)?.of(subtag) ?? code
    } catch {
        return code
    }
}

const sharedNameCache = new Map<string, Set<string>>()

/** Names that more than one listed language has in this reader's language, such as "Chinese". */
function sharedLanguageNames(uiLocale: string): Set<string> {
    const cached = sharedNameCache.get(uiLocale)
    if (cached !== undefined) {
        return cached
    }
    const seen = new Set<string>()
    const shared = new Set<string>()
    for (const option of localeDisplayOptions) {
        const name = languageName(option.code, uiLocale)
        if (seen.has(name)) {
            shared.add(name)
        }
        seen.add(name)
    }
    sharedNameCache.set(uiLocale, shared)
    return shared
}

function regionName(code: string, uiLocale: string): string {
    const region = code.replace('_', '-').split('-')[1] ?? ''
    if (!/^[A-Z]{2}$/.test(region)) {
        return ''
    }
    try {
        return new Intl.DisplayNames([uiLocale.replace('_', '-') || 'en', 'en'], { type: 'region' }).of(region) ?? ''
    } catch {
        return ''
    }
}

/**
 * A spoken language's label in a picker, in the reader's language. Only a language whose name
 * another listed language shares (zh_CN and zh_TW are both "Chinese") adds its region.
 */
export function spokenLanguageLabel(code: string, uiLocale: string): string {
    const name = languageName(code, uiLocale)
    if (!sharedLanguageNames(uiLocale).has(name)) {
        return name
    }
    const region = regionName(code, uiLocale)
    return region === '' ? name : `${name} (${region})`
}

/**
 * Names for a list of spoken-language codes in the reader's language, in order. Codes the
 * directory does not list are dropped, as before, and a name is shown once: `zh_CN` and
 * `zh_TW` are both "Chinese".
 */
/** Whether the directory lists this spoken-language code (`localeDisplayOptions`). */
export function isListedLanguage(code: string): boolean {
    return KNOWN_LANGUAGE_CODES.has(code)
}

export function spokenLanguageNames(codes: readonly string[], uiLocale: string): string[] {
    const names = codes
        .filter(isListedLanguage)
        .map(code => languageName(code, uiLocale))
    return [...new Set(names)]
}
