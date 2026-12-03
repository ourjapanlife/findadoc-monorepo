import { describe, expect, it } from 'vitest'
import { BookingExportColumnGroup, Locale, type BookingExportColumn } from '@findadoc/graphql'
import {
    defaultExportColumnIds,
    defaultExportPeriod,
    exportLabels,
    exportNameLocale,
    isExportPeriodValid,
    orderedExportColumnIds
} from '~/utils/booking/bookingExport'

const columns: BookingExportColumn[] = [
    {
        id: 'status',
        labelKey: 'clinicDashboard.export.columns.status',
        group: BookingExportColumnGroup.Booking,
        valueLabelKeys: ['bookingDashboard.appointmentStatus.confirmed']
    },
    {
        id: 'answer.email',
        labelKey: 'bookingPage.fields.email',
        group: BookingExportColumnGroup.Answer,
        valueLabelKeys: []
    },
    {
        id: 'answer.reason',
        labelKey: 'bookingPage.fields.reason',
        group: BookingExportColumnGroup.Medical,
        valueLabelKeys: []
    }
]

const messages: Record<string, string> = {
    'clinicDashboard.export.columns.status': 'Status',
    'bookingDashboard.appointmentStatus.confirmed': 'Confirmed',
    'bookingPage.fields.email': 'Email',
    'bookingPage.fields.reason': 'Reason'
}
const t = (key: string) => messages[key] ?? key
const te = (key: string) => key in messages

describe('booking export (#207)', () => {
    it('starts with every column except medical answers', () => {
        expect(defaultExportColumnIds(columns)).to.deep.equal(['status', 'answer.email'])
    })

    it('keeps the API column order whatever order the boxes were ticked in', () => {
        expect(orderedExportColumnIds(columns, new Set(['answer.reason', 'status']))).to.deep.equal([
            'status',
            'answer.reason'
        ])
    })

    it('sends heading and value text for the chosen columns only', () => {
        expect(exportLabels(columns, ['status'], t, te)).to.deep.equal([
            { key: 'clinicDashboard.export.columns.status', text: 'Status' },
            { key: 'bookingDashboard.appointmentStatus.confirmed', text: 'Confirmed' }
        ])
    })

    it('leaves out a key the site has no text for', () => {
        const unknown: BookingExportColumn = {
            id: 'answer.newField',
            labelKey: 'bookingPage.fields.newField',
            group: BookingExportColumnGroup.Answer,
            valueLabelKeys: []
        }
        expect(exportLabels([unknown], ['answer.newField'], t, te)).to.deep.equal([])
    })

    it('names doctors in Japanese on a Japanese page and in romaji elsewhere', () => {
        expect(exportNameLocale('ja-JP')).to.equal(Locale.JaJp)
        expect(exportNameLocale('en-US')).to.equal(Locale.EnUs)
        expect(exportNameLocale('vi-VN')).to.equal(Locale.EnUs)
    })

    it('opens on the last 30 Japan days, today included', () => {
        // 23:30 UTC on 9 November is 08:30 on 10 November in Japan.
        expect(defaultExportPeriod(new Date('2026-11-09T23:30:00.000Z'))).to.deep.equal({
            from: '2026-10-12',
            to: '2026-11-10'
        })
    })

    it('needs both days, with the first not after the last', () => {
        expect(isExportPeriodValid('2026-11-01', '2026-11-30')).to.equal(true)
        expect(isExportPeriodValid('2026-11-30', '2026-11-30')).to.equal(true)
        expect(isExportPeriodValid('2026-12-01', '2026-11-30')).to.equal(false)
        expect(isExportPeriodValid('', '2026-11-30')).to.equal(false)
    })
})
