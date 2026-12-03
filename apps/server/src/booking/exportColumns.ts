import {
    BookingExportColumnGroup,
    BookingFieldSensitivity,
    BookingFormFieldType,
    type BookingExportColumn
} from '@findadoc/graphql'
import { formSourceById } from './formDefinitions.js'
import { APPOINTMENT_STATUS, type AppointmentStatus } from './lifecycle.js'

/**
 * The columns a clinic may put in a booking export (#207). Request columns come first, then
 * one column per form answer in the clinic's form order. File fields are never a column:
 * `documentProvided` says yes or no instead. Headings and values are site i18n keys, because
 * the site holds the translations and sends their text back with the export.
 */

export const REQUEST_COLUMN = {
    REQUEST_ID: 'requestId',
    STATUS: 'status',
    REQUESTED_AT: 'requestedAt',
    STARTS_AT: 'startsAt',
    ENDS_AT: 'endsAt',
    DURATION_MINUTES: 'durationMinutes',
    DOCTOR: 'doctor',
    LANGUAGES: 'languages',
    DOCUMENT_PROVIDED: 'documentProvided'
} as const

export type RequestColumn = typeof REQUEST_COLUMN[keyof typeof REQUEST_COLUMN]

const REQUEST_COLUMNS: readonly RequestColumn[] = Object.values(REQUEST_COLUMN)

export function isRequestColumn(value: string): value is RequestColumn {
    return REQUEST_COLUMNS.some(column => column === value)
}

/** An answer column's id is the form field id behind this prefix, so it never meets a request column. */
export const ANSWER_COLUMN_PREFIX = 'answer.'

export const EXPORT_YES_KEY = 'clinicDashboard.export.values.yes'
export const EXPORT_NO_KEY = 'clinicDashboard.export.values.no'

/** Site key for an appointment status, as the dashboard labels it. */
export const APPOINTMENT_STATUS_LABEL_KEYS: Readonly<Record<AppointmentStatus, string>> = {
    [APPOINTMENT_STATUS.REQUESTED]: 'bookingDashboard.appointmentStatus.requested',
    [APPOINTMENT_STATUS.PENDING_PAYMENT]: 'bookingDashboard.appointmentStatus.pendingPayment',
    [APPOINTMENT_STATUS.CONFIRMED]: 'bookingDashboard.appointmentStatus.confirmed',
    [APPOINTMENT_STATUS.DECLINED]: 'bookingDashboard.appointmentStatus.declined',
    [APPOINTMENT_STATUS.CANCELLED]: 'bookingDashboard.appointmentStatus.cancelled',
    [APPOINTMENT_STATUS.COMPLETED]: 'bookingDashboard.appointmentStatus.completed'
}

function requestColumn(id: RequestColumn, valueLabelKeys: string[] = []): BookingExportColumn {
    return {
        id,
        labelKey: `clinicDashboard.export.columns.${id}`,
        group: BookingExportColumnGroup.Booking,
        valueLabelKeys
    }
}

function requestColumns(): BookingExportColumn[] {
    return REQUEST_COLUMNS.map(id => {
        if (id === REQUEST_COLUMN.STATUS) {
            return requestColumn(id, Object.values(APPOINTMENT_STATUS_LABEL_KEYS))
        }
        if (id === REQUEST_COLUMN.DOCUMENT_PROVIDED) {
            return requestColumn(id, [EXPORT_YES_KEY, EXPORT_NO_KEY])
        }
        return requestColumn(id)
    })
}

/**
 * One column per answer field of these forms, first form first. A field id on two forms is
 * one column, with the first form's heading. The name comes first, as staffAnswers shows it.
 */
function answerColumns(formIds: readonly string[]): BookingExportColumn[] {
    const columns: BookingExportColumn[] = []
    const seen = new Set<string>()
    for (const formId of formIds) {
        for (const formField of formSourceById(formId)?.fields ?? []) {
            if (formField.type === BookingFormFieldType.File || seen.has(formField.id)) {
                continue
            }
            seen.add(formField.id)
            const column: BookingExportColumn = {
                id: `${ANSWER_COLUMN_PREFIX}${formField.id}`,
                labelKey: formField.labelKey,
                group: formField.sensitivity === BookingFieldSensitivity.Medical
                    ? BookingExportColumnGroup.Medical
                    : BookingExportColumnGroup.Answer,
                valueLabelKeys: (formField.options ?? []).map(option => option.labelKey)
            }
            if (formField.id === 'fullName') {
                columns.unshift(column)
            } else {
                columns.push(column)
            }
        }
    }
    return columns
}

/** Field id -> stored option value -> site key, so a select answer prints as its label. First form wins. */
export function answerOptionLabelKeys(formIds: readonly string[]): Map<string, Map<string, string>> {
    const byField = new Map<string, Map<string, string>>()
    for (const formId of formIds) {
        for (const formField of formSourceById(formId)?.fields ?? []) {
            if (byField.has(formField.id) || formField.options === null || formField.options === undefined) {
                continue
            }
            byField.set(formField.id, new Map(formField.options.map(option => [option.value, option.labelKey])))
        }
    }
    return byField
}

/** Every column this clinic may export, for the forms it offers and the forms its requests used. */
export function exportColumnsFor(formIds: readonly string[]): BookingExportColumn[] {
    return [...requestColumns(), ...answerColumns(formIds)]
}
