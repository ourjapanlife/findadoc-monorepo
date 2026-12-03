import { BookingExportFormat, Locale, type BookingExportInput } from '@findadoc/graphql'
import { isDateKey } from '@findadoc/utils'
import { UUID_REGEX } from './validateFacility.js'

export const MAX_EXPORT_COLUMNS = 80
export const MAX_EXPORT_COLUMN_ID_LENGTH = 100
export const MAX_EXPORT_LABELS = 500
export const MAX_EXPORT_LABEL_KEY_LENGTH = 150
export const MAX_EXPORT_LABEL_TEXT_LENGTH = 200

// A site i18n key: dotted words, nothing else.
const LABEL_KEY = /^[A-Za-z0-9_.-]+$/

export type ExportNameLocale = Locale.EnUs | Locale.JaJp

export type ValidBookingExport = {
    facilityId: string
    format: BookingExportFormat
    /** Both Japan days, inclusive, or null for all time. */
    period: { from: string, to: string } | null
    columns: string[]
    labels: Map<string, string>
    nameLocale: ExportNameLocale
}

function validPeriod(
    from: string | null | undefined,
    to: string | null | undefined
): ValidBookingExport['period'] | undefined {
    const start = from?.trim() ?? ''
    const end = to?.trim() ?? ''
    if (start === '' && end === '') {
        return null
    }
    // Same-width ISO days compare in calendar order.
    if (!isDateKey(start) || !isDateKey(end) || start > end) {
        return undefined
    }
    return { from: start, to: end }
}

function validColumns(columns: readonly string[]): string[] | undefined {
    const unique = [...new Set(columns)]
    if (unique.length === 0 || unique.length !== columns.length || unique.length > MAX_EXPORT_COLUMNS) {
        return undefined
    }
    return unique.every(column => column.length > 0 && column.length <= MAX_EXPORT_COLUMN_ID_LENGTH)
        ? unique
        : undefined
}

function validLabels(labels: BookingExportInput['labels']): Map<string, string> | undefined {
    if (labels.length > MAX_EXPORT_LABELS) {
        return undefined
    }
    const map = new Map<string, string>()
    for (const label of labels) {
        const text = label.text.trim()
        if (label.key.length > MAX_EXPORT_LABEL_KEY_LENGTH || !LABEL_KEY.test(label.key)
            || text.length > MAX_EXPORT_LABEL_TEXT_LENGTH) {
            return undefined
        }
        map.set(label.key, text)
    }
    return map
}

/**
 * Checks an export request from the dashboard (#207). Returns the clean value, or the name of the
 * first field that is not valid. Whether each column exists for this clinic is the service's check.
 */
export function validateBookingExport(input: BookingExportInput): { value: ValidBookingExport } | { field: string } {
    const facilityId = input.facilityId.trim()
    if (!UUID_REGEX.test(facilityId)) {
        return { field: 'facilityId' }
    }
    if (input.format !== BookingExportFormat.Csv && input.format !== BookingExportFormat.Xlsx) {
        return { field: 'format' }
    }
    const period = validPeriod(input.from, input.to)
    if (period === undefined) {
        return { field: 'from' }
    }
    const columns = validColumns(input.columns)
    if (columns === undefined) {
        return { field: 'columns' }
    }
    const labels = validLabels(input.labels)
    if (labels === undefined) {
        return { field: 'labels' }
    }
    if (input.nameLocale !== Locale.EnUs && input.nameLocale !== Locale.JaJp) {
        return { field: 'nameLocale' }
    }
    return {
        value: { facilityId, format: input.format, period, columns, labels, nameLocale: input.nameLocale }
    }
}
