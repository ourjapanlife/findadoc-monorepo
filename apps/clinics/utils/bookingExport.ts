import {
    BookingExportColumnGroup,
    Locale,
    type BookingExportColumn,
    type BookingExportLabel
} from '@findadoc/graphql'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import { addDaysToKey, jstDateKey } from '@findadoc/web-base/utils/booking/japanTime'

/**
 * The Export tab. The API builds the file; the site names the columns and sends the
 * heading and value text in the reader's language, because the translations live here.
 */

type Translate = (key: string) => string
type HasTranslation = (key: string) => boolean

/** The order the tab lists the groups in. Medical answers come last and start unchecked. */
export const EXPORT_COLUMN_GROUPS = [
    BookingExportColumnGroup.Booking,
    BookingExportColumnGroup.Answer,
    BookingExportColumnGroup.Medical
] as const

/** Every column except health information, which a clinic opts into one field at a time. */
export function defaultExportColumnIds(columns: readonly BookingExportColumn[]): string[] {
    return columns.filter(column => column.group !== BookingExportColumnGroup.Medical).map(column => column.id)
}

/** The chosen ids in the API's column order, so the file reads the same way as the tab. */
export function orderedExportColumnIds(columns: readonly BookingExportColumn[], chosen: ReadonlySet<string>): string[] {
    return columns.filter(column => chosen.has(column.id)).map(column => column.id)
}

/** Heading and value text for the chosen columns. A key with no translation is left for the API to print. */
export function exportLabels(
    columns: readonly BookingExportColumn[],
    chosenIds: readonly string[],
    t: Translate,
    te: HasTranslation
): BookingExportLabel[] {
    const keys = new Set<string>()
    for (const column of columns) {
        if (chosenIds.includes(column.id)) {
            keys.add(column.labelKey)
            column.valueLabelKeys.forEach(key => keys.add(key))
        }
    }
    return [...keys].filter(te).map(key => ({ key, text: t(key) }))
}

/** Doctor and language names in the file: Japanese for a Japanese page, romaji and English otherwise. */
export function exportNameLocale(i18nLocale: string): Locale.JaJp | Locale.EnUs {
    return isJapaneseLocale(i18nLocale) ? Locale.JaJp : Locale.EnUs
}

/** The range the tab opens with: the last 30 Japan days, today included. */
export function defaultExportPeriod(now: Date = new Date()): { from: string, to: string } {
    const to = jstDateKey(now)
    return { from: addDaysToKey(to, -29), to }
}

/** Both days filled, and the first not after the last. Same-width ISO days compare in calendar order. */
export function isExportPeriodValid(from: string, to: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && from <= to
}

// Safari and Firefox can drop a download whose object URL is revoked in the same tick as the click.
const REVOKE_AFTER_MS = 10000

/** Hands the API's base64 file to the browser as a download. Nothing is kept after it. */
export function downloadExportFile(contentBase64: string, fileName: string, contentType: string): void {
    const binary = atob(contentBase64)
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0))
    const url = URL.createObjectURL(new Blob([bytes], { type: contentType }))
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS)
}
