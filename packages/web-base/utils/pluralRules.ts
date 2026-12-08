type PluralRule = (choice: number, choicesLength: number, defaultRule?: PluralRule) => number

/** vue-i18n's own rule: zero | one | other, or one | other for two choices. */
function defaultPluralIndex(choice: number, choicesLength: number): number {
    const count = Math.abs(choice)
    if (choicesLength === 2) {
        return count === 1 ? 0 : 1
    }
    return Math.min(count, 2)
}

/**
 * Russian plurals. A message with four choices is `zero | one | few | many`, chosen by the
 * CLDR rule: 1, 21, 31 take one; 2–4, 22–24 take few; 5–20, 25–30 and 11–14 take many.
 * A message with fewer choices is written without a counted noun ("Клиник: {n}"), so it
 * keeps vue-i18n's default choice.
 */
export const russianPluralIndex: PluralRule = (choice, choicesLength, defaultRule) => {
    if (choicesLength < 4) {
        return (defaultRule ?? defaultPluralIndex)(choice, choicesLength)
    }
    const count = Math.abs(choice)
    if (count === 0) {
        return 0
    }
    const lastDigit = count % 10
    const lastTwoDigits = count % 100
    if (lastDigit === 1 && lastTwoDigits !== 11) {
        return 1
    }
    if (lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14)) {
        return 2
    }
    return 3
}

/** Plural rules by locale code, for the vue-i18n config. Other locales use the default. */
export const PLURAL_RULES: Readonly<Record<string, PluralRule>> = {
    'ru-RU': russianPluralIndex
}
