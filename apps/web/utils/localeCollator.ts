/**
 * A collator for an i18n locale code. Our codes use an underscore (`ja_JP`), which `Intl` refuses
 * with a RangeError, so the code becomes a BCP 47 tag (`ja-JP`) first. An unknown tag falls back
 * to the runtime default instead of throwing.
 */
export function localeCollator(i18nLocale: string): Intl.Collator {
    const options: Intl.CollatorOptions = { sensitivity: 'base' }
    try {
        return new Intl.Collator(i18nLocale.replace(/_/g, '-'), options)
    } catch {
        return new Intl.Collator(undefined, options)
    }
}

/** Options sorted by their label in the reader's language. The input is left alone. */
export function sortByDisplayText<T extends { displayText: string }>(options: readonly T[], i18nLocale: string): T[] {
    const collator = localeCollator(i18nLocale)
    return [...options].sort((left, right) => collator.compare(left.displayText, right.displayText))
}
