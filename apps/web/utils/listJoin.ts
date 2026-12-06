/** Locales whose lists use the ideographic comma (、) instead of a comma and a space. */
const IDEOGRAPHIC_COMMA_LOCALES = new Set(['ja-JP', 'zh-CN'])

/** The separator a short list uses in the page's language: `、` in Japanese and Chinese, `, ` elsewhere. */
export function listSeparator(localeCode: string): string {
    return IDEOGRAPHIC_COMMA_LOCALES.has(localeCode) ? '、' : ', '
}

/** Joins a short list (specialties, languages) the way the page's language writes one: `内科、小児科`. */
export function joinListForLocale(items: readonly string[], localeCode: string): string {
    return items.join(listSeparator(localeCode))
}
