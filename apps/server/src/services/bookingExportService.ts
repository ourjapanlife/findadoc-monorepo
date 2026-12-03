import { BookingExportFormat, Locale, type BookingExportColumn, type BookingExportFile, type LocalizedName } from '@findadoc/graphql'
import { PUBLISHED_LANGUAGE_NAMES, isPublishedLocale } from '@findadoc/utils'
import { isClinicMember, type BookingAccess } from '../booking/access.js'
import {
    ANSWER_COLUMN_PREFIX,
    APPOINTMENT_STATUS_LABEL_KEYS,
    EXPORT_NO_KEY,
    EXPORT_YES_KEY,
    REQUEST_COLUMN,
    answerOptionLabelKeys,
    exportColumnsFor,
    isRequestColumn,
    type RequestColumn
} from '../booking/exportColumns.js'
import { CSV_CONTENT_TYPE, XLSX_CONTENT_TYPE, csvFile, xlsxFile, type ExportCell } from '../booking/exportFile.js'
import { parseFormDefinitionIds } from '../booking/formDefinitions.js'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '../booking/lifecycle.js'
import { JST_OFFSET_MS } from '../booking/schedule.js'
import { db } from '../kyselyClient.js'
import { logger } from '../logger.js'
import { ErrorCode, type Result } from '../result.js'
import { UUID_REGEX } from '../validation/validateFacility.js'
import { validateBookingExport, type ExportNameLocale, type ValidBookingExport } from '../validation/validateBookingExport.js'

/**
 * The Export tab (#207): one clinic's booking requests as a CSV or Excel file, built here.
 * A clinic member (owner or staff) exports their own clinic; anyone else reads not found,
 * admins included (#192). The facility filter is in the query. Purged answers are already
 * empty, a purged upload does not count as a document, and no file is ever in the export.
 * The access log names ids, the filters, the columns, and the row count, never a patient.
 */

/** Requests in one file. More than that reports truncated. */
export const EXPORT_MAX_ROWS = 1000
/** File bytes before base64. Lambda answers at most 6 MB, and base64 adds a third. */
export const EXPORT_MAX_BYTES = 3 * 1024 * 1024

const DAY_MS = 24 * 60 * 60 * 1000

function failure(field: string, errorCode: ErrorCode, httpStatus: number): Result<never> {
    return { data: undefined as never, hasErrors: true, errors: [{ field, errorCode, httpStatus }] }
}

function errorName(error: unknown): string {
    return error instanceof Error ? error.name : 'unknown'
}

/** The forms the clinic offers now, then any other form its requests were sent on. */
async function clinicFormIds(facilityId: string): Promise<string[]> {
    const [settings, used] = await Promise.all([
        db.selectFrom('booking_settings')
            .select('form_definition_ids')
            .where('facility_id', '=', facilityId)
            .executeTakeFirst(),
        db.selectFrom('booking_submissions')
            .select('form_definition_id')
            .distinct()
            .where('facility_id', '=', facilityId)
            .execute()
    ])
    const offered = parseFormDefinitionIds(settings?.form_definition_ids ?? [])
    const extra = parseFormDefinitionIds(used.map(row => row.form_definition_id))
        .filter(formId => !offered.includes(formId))
    return used.length === 0 ? offered : [...offered, ...extra]
}

/** The columns a clinic member may pick on the Export tab. Another clinic reads as not found. */
export async function listBookingExportColumns(
    facilityId: string,
    access: BookingAccess
): Promise<Result<BookingExportColumn[]>> {
    if (!UUID_REGEX.test(facilityId)) {
        return failure('facilityId', ErrorCode.INVALID_INPUT, 400)
    }
    if (!isClinicMember(access, facilityId)) {
        return failure('facilityId', ErrorCode.NOT_FOUND, 404)
    }
    try {
        return { data: exportColumnsFor(await clinicFormIds(facilityId)), hasErrors: false }
    } catch (error) {
        logger.error('booking export columns failed', {
            type: 'bookingExport',
            facilityId,
            errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
            errorName: errorName(error)
        })
        return failure('facilityId', ErrorCode.INTERNAL_SERVER_ERROR, 500)
    }
}

/** The first instant of a Japan day, and of the day after the last one. */
export function japanDayBounds(from: string, to: string): { start: Date, end: Date } {
    return {
        start: new Date(Date.parse(`${from}T00:00:00.000Z`) - JST_OFFSET_MS),
        end: new Date(Date.parse(`${to}T00:00:00.000Z`) - JST_OFFSET_MS + DAY_MS)
    }
}

/** 'YYYY-MM-DD HH:mm' in Japan time, the way a clinic reads a booking time. */
export function japanDateTime(value: string | Date | null): string | null {
    if (value === null) {
        return null
    }
    const time = new Date(value).getTime()
    if (Number.isNaN(time)) {
        return null
    }
    return new Date(time + JST_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ')
}

async function exportRows(facilityId: string, period: ValidBookingExport['period']) {
    let query = db.selectFrom('booking_submissions as booking')
        .leftJoin('booking_appointments as appointment', 'appointment.booking_submission_id', 'booking.id')
        .leftJoin('hps as practitioner', 'practitioner.id', 'booking.practitioner_id')
        .where('booking.facility_id', '=', facilityId)
    if (period !== null) {
        const { start, end } = japanDayBounds(period.from, period.to)
        query = query
            .where('appointment.starts_at', '>=', start.toISOString())
            .where('appointment.starts_at', '<', end.toISOString())
    }
    return query
        .select([
            'booking.id',
            'booking.created_date',
            'booking.spoken_languages',
            'booking.answers',
            'appointment.status as appointment_status',
            'appointment.starts_at',
            'appointment.ends_at',
            'appointment.duration_minutes',
            'practitioner.names as practitioner_names'
        ])
        .orderBy('appointment.starts_at', order => order.desc().nullsLast())
        .orderBy('booking.created_date', 'desc')
        .limit(EXPORT_MAX_ROWS + 1)
        .execute()
}

type ExportRow = Awaited<ReturnType<typeof exportRows>>[number]

/** Requests that still have an upload. A purged upload is gone, so it does not count (#212). */
async function requestsWithDocuments(ids: readonly string[]): Promise<Set<string>> {
    if (ids.length === 0) {
        return new Set()
    }
    const rows = await db.selectFrom('booking_uploads')
        .select('booking_submission_id')
        .where('booking_submission_id', 'in', ids)
        .where('purged_at', 'is', null)
        .execute()
    return new Set(rows.map(row => row.booking_submission_id).filter((id): id is string => typeof id === 'string'))
}

function isAppointmentStatus(value: string): value is AppointmentStatus {
    return Object.values(APPOINTMENT_STATUS).some(status => status === value)
}

/** Japanese names are family name first, like formatHealthcareProfessionalName on the site. */
export function doctorName(names: readonly LocalizedName[] | null, nameLocale: ExportNameLocale): string | null {
    const name = names?.find(candidate => candidate.locale === nameLocale)
    if (name === undefined) {
        return null
    }
    return nameLocale === Locale.JaJp
        ? `${name.lastName} ${name.firstName}`.trim()
        : `${name.firstName} ${name.lastName}`.trim()
}

function languageNames(codes: readonly string[] | null, nameLocale: ExportNameLocale): string | null {
    if (codes === null || codes.length === 0) {
        return null
    }
    const names = codes.map(code => {
        if (!isPublishedLocale(code)) {
            return code
        }
        const published = PUBLISHED_LANGUAGE_NAMES[code]
        return nameLocale === Locale.JaJp ? published.nameJa : published.nameEn
    })
    return names.join(nameLocale === Locale.JaJp ? '、' : ', ')
}

type CellContext = {
    labels: ReadonlyMap<string, string>
    nameLocale: ExportNameLocale
    withDocuments: ReadonlySet<string>
    optionLabelKeys: ReadonlyMap<string, ReadonlyMap<string, string>>
}

/** The reader's text for a site key, or the stored value when the site sent none. */
function labelled(key: string | undefined, fallback: string, context: CellContext): string {
    const text = key === undefined ? undefined : context.labels.get(key)
    return text === undefined || text === '' ? fallback : text
}

function statusCell(row: ExportRow, context: CellContext): ExportCell {
    const status = row.appointment_status
    if (status === null) {
        return null
    }
    return isAppointmentStatus(status) ? labelled(APPOINTMENT_STATUS_LABEL_KEYS[status], status, context) : status
}

/** One cell per request column. A Record, so a new request column fails typecheck until it has a cell. */
const REQUEST_CELLS: Readonly<Record<RequestColumn, (row: ExportRow, context: CellContext) => ExportCell>> = {
    [REQUEST_COLUMN.REQUEST_ID]: row => row.id,
    [REQUEST_COLUMN.STATUS]: statusCell,
    [REQUEST_COLUMN.REQUESTED_AT]: row => japanDateTime(row.created_date),
    [REQUEST_COLUMN.STARTS_AT]: row => japanDateTime(row.starts_at),
    [REQUEST_COLUMN.ENDS_AT]: row => japanDateTime(row.ends_at),
    [REQUEST_COLUMN.DURATION_MINUTES]: row => row.duration_minutes,
    [REQUEST_COLUMN.DOCTOR]: (row, context) => doctorName(row.practitioner_names, context.nameLocale),
    [REQUEST_COLUMN.LANGUAGES]: (row, context) => languageNames(row.spoken_languages, context.nameLocale),
    [REQUEST_COLUMN.DOCUMENT_PROVIDED]: (row, context) => context.withDocuments.has(row.id)
        ? labelled(EXPORT_YES_KEY, 'yes', context)
        : labelled(EXPORT_NO_KEY, 'no', context)
}

function parsedAnswers(value: unknown): Record<string, unknown> {
    if (typeof value === 'string') {
        try {
            const parsed: unknown = JSON.parse(value)
            return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : {}
        } catch {
            return {}
        }
    }
    return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

/** A purged request's answers are `{}`, so every answer column is blank (#212). */
function answerCell(fieldId: string, answers: Record<string, unknown>, context: CellContext): ExportCell {
    const value = answers[fieldId]
    if (typeof value !== 'string' || value.trim() === '') {
        return null
    }
    return labelled(context.optionLabelKeys.get(fieldId)?.get(value), value, context)
}

function rowCells(columns: readonly string[], row: ExportRow, context: CellContext): ExportCell[] {
    const answers = parsedAnswers(row.answers)
    return columns.map(column => isRequestColumn(column)
        ? REQUEST_CELLS[column](row, context)
        : answerCell(column.slice(ANSWER_COLUMN_PREFIX.length), answers, context))
}

function headerCells(
    columns: readonly string[],
    catalog: readonly BookingExportColumn[],
    context: CellContext
): string[] {
    return columns.map(column => labelled(catalog.find(item => item.id === column)?.labelKey, column, context))
}

/** No patient or clinic data: the period, or the day of the export when it is all time. */
export function exportFileName(
    period: ValidBookingExport['period'],
    format: BookingExportFormat,
    now = new Date()
): string {
    const extension = format === BookingExportFormat.Xlsx ? 'xlsx' : 'csv'
    const span = period === null
        ? `all-${new Date(now.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10)}`
        : `${period.from}-to-${period.to}`
    return `bookings-${span}.${extension}`
}

function fileBytes(format: BookingExportFormat, header: string[], rows: ExportCell[][]): Uint8Array {
    return format === BookingExportFormat.Xlsx ? xlsxFile(header, rows) : csvFile(header, rows)
}

async function buildExport(
    input: ValidBookingExport,
    catalog: readonly BookingExportColumn[],
    formIds: readonly string[]
): Promise<{ bytes: Uint8Array, rowCount: number, truncated: boolean }> {
    const rows = await exportRows(input.facilityId, input.period)
    const truncated = rows.length > EXPORT_MAX_ROWS
    const kept = rows.slice(0, EXPORT_MAX_ROWS)
    const context: CellContext = {
        labels: input.labels,
        nameLocale: input.nameLocale,
        withDocuments: input.columns.includes(REQUEST_COLUMN.DOCUMENT_PROVIDED)
            ? await requestsWithDocuments(kept.map(row => row.id))
            : new Set(),
        optionLabelKeys: answerOptionLabelKeys(formIds)
    }
    const bytes = fileBytes(
        input.format,
        headerCells(input.columns, catalog, context),
        kept.map(row => rowCells(input.columns, row, context))
    )
    return { bytes, rowCount: kept.length, truncated }
}

function logExport(input: ValidBookingExport, outcome: Record<string, unknown>, actorSub: string | undefined): void {
    logger.info('booking export', {
        type: 'bookingExport',
        facilityId: input.facilityId,
        format: input.format,
        from: input.period?.from ?? 'all',
        to: input.period?.to ?? 'all',
        columns: input.columns.join(','),
        ...outcome,
        actor: actorSub ?? 'unknown'
    })
}

/**
 * One export file for a clinic member's own clinic. Up to 1000 requests, newest visit first,
 * within the chosen Japan days of appointment start, or all time.
 */
export async function exportBookings(
    rawInput: Parameters<typeof validateBookingExport>[0],
    access: BookingAccess,
    actorSub?: string
): Promise<Result<BookingExportFile>> {
    const validated = validateBookingExport(rawInput)
    if ('field' in validated) {
        return failure(validated.field, ErrorCode.INVALID_INPUT, 400)
    }
    const input = validated.value
    if (!isClinicMember(access, input.facilityId)) {
        return failure('facilityId', ErrorCode.NOT_FOUND, 404)
    }

    try {
        const formIds = await clinicFormIds(input.facilityId)
        const catalog = exportColumnsFor(formIds)
        if (!input.columns.every(column => catalog.some(item => item.id === column))) {
            return failure('columns', ErrorCode.INVALID_INPUT, 400)
        }

        const { bytes, rowCount, truncated } = await buildExport(input, catalog, formIds)
        if (bytes.byteLength > EXPORT_MAX_BYTES) {
            logExport(input, { rowCount, truncated, byteSize: bytes.byteLength, refused: true }, actorSub)
            return failure('columns', ErrorCode.EXPORT_TOO_LARGE, 413)
        }
        logExport(input, { rowCount, truncated, byteSize: bytes.byteLength }, actorSub)

        return {
            data: {
                fileName: exportFileName(input.period, input.format),
                contentType: input.format === BookingExportFormat.Xlsx ? XLSX_CONTENT_TYPE : CSV_CONTENT_TYPE,
                contentBase64: Buffer.from(bytes).toString('base64'),
                rowCount,
                truncated
            },
            hasErrors: false
        }
    } catch (error) {
        logger.error('booking export failed', {
            type: 'bookingExport',
            facilityId: input.facilityId,
            errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
            errorName: errorName(error)
        })
        return failure('facilityId', ErrorCode.INTERNAL_SERVER_ERROR, 500)
    }
}
