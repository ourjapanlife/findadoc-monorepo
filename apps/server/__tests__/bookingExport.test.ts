import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { faker } from '@faker-js/faker'
import { strFromU8, unzipSync } from 'fflate'
import {
    BookingExportColumnGroup,
    BookingExportFormat,
    Locale,
    type BookingExportInput
} from '@findadoc/graphql'
import { db } from '../src/kyselyClient.js'
import { MEMBERSHIP_ROLE, type BookingAccess } from '../src/booking/access.js'
import { columnLetters, csvCell } from '../src/booking/exportFile.js'
import { DEFAULT_BOOKING_FORM_ID, SHOWCASE_BOOKING_FORM_ID } from '../src/booking/formDefinitions.js'
import { APPOINTMENT_STATUS, type AppointmentStatus } from '../src/booking/lifecycle.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { logger } from '../src/logger.js'
import { ErrorCode } from '../src/result.js'
import * as bookingExportService from '../src/services/bookingExportService.js'
import * as clinicAccessService from '../src/services/clinicAccessService.js'
import * as facilityService from '../src/services/facilityService.js'
import { asJsonb } from '../utils/dbUtils.js'
import { fakePatient } from './fixtures/fakePatient.js'

const memberOf = (facilityId: string, role: 'owner' | 'staff'): BookingAccess => ({
    isAdmin: false,
    memberships: new Map([[facilityId, role]])
})

/** A UTC instant from a Japan wall-clock time. */
const japan = (dateTime: string) => new Date(`${dateTime}:00+09:00`).toISOString()

/** The CSV as rows of cell text, without the BOM. Cells hold no newline in these tests. */
function csvRows(base64: string): string[][] {
    const text = Buffer.from(base64, 'base64').toString('utf8')
    expect(text.charCodeAt(0)).toBe(0xFEFF)
    return text.slice(1).trimEnd().split('\r\n').map(line =>
        line.slice(1, -1).split('","').map(cell => cell.replace(/""/g, '"')))
}

describe('booking export (#207)', () => {
    let facilityId = ''
    let otherFacilityId = ''
    let owner: BookingAccess
    let staff: BookingAccess

    beforeAll(async () => {
        for (const assign of [(id: string) => { facilityId = id }, (id: string) => { otherFacilityId = id }]) {
            const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), 'test|moderator')
            expect(created.hasErrors).toBe(false)
            assign(created.data.id)
        }
        owner = memberOf(facilityId, MEMBERSHIP_ROLE.OWNER)
        staff = memberOf(facilityId, MEMBERSHIP_ROLE.STAFF)
        const settings = await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [30],
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID, SHOWCASE_BOOKING_FORM_ID]
        }, { isAdmin: true, memberships: new Map([[facilityId, MEMBERSHIP_ROLE.OWNER]]) })
        expect(settings.hasErrors).toBe(false)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    afterAll(async () => {
        for (const id of [facilityId, otherFacilityId]) {
            await db.deleteFrom('booking_uploads').where('facility_id', '=', id).execute()
            await db.deleteFrom('booking_appointments').where('facility_id', '=', id).execute()
            await db.deleteFrom('booking_submissions').where('facility_id', '=', id).execute()
            await db.deleteFrom('booking_settings').where('facility_id', '=', id).execute()
            await db.deleteFrom('facilities').where('id', '=', id).execute()
        }
    })

    // Every stored request has this patient's answers unless a test overrides one.
    const patient = fakePatient()
    const uploadFileName = faker.system.commonFileName('pdf')

    /** A stored request with one appointment, as submitBooking would leave it. */
    async function storeRequest(
        startsAt: string,
        options: {
            status?: AppointmentStatus
            answers?: Record<string, string>
            target?: string
            purged?: boolean
        } = {}
    ): Promise<string> {
        const target = options.target ?? facilityId
        const submission = await db.insertInto('booking_submissions')
            .values({
                facility_id: target,
                clinic_site_id: null,
                form_definition_id: SHOWCASE_BOOKING_FORM_ID,
                form_version: 4,
                locale: 'en-US',
                spoken_languages: ['en_US', 'ja_JP'],
                answers: asJsonb(options.purged === true ? {} : {
                    ...patient,
                    consultationLanguage: 'en',
                    ...options.answers
                }),
                answers_purged_at: options.purged === true ? new Date().toISOString() : null,
                status: 'received'
            })
            .returning('id')
            .executeTakeFirstOrThrow()
        const end = new Date(Date.parse(startsAt) + 30 * 60 * 1000).toISOString()
        await db.insertInto('booking_appointments')
            .values({
                facility_id: target,
                clinic_site_id: null,
                booking_submission_id: submission.id,
                starts_at: startsAt,
                ends_at: end,
                duration_minutes: 30,
                status: options.status ?? APPOINTMENT_STATUS.CONFIRMED
            })
            .execute()
        return submission.id
    }

    async function storeUpload(submissionId: string, purged: boolean): Promise<void> {
        await db.insertInto('booking_uploads')
            .values({
                facility_id: facilityId,
                clinic_site_id: null,
                booking_submission_id: submissionId,
                field_id: 'insuranceDocument',
                object_key: `uploads/booking/test/${submissionId}.pdf`,
                content_type: 'application/pdf',
                file_name: uploadFileName,
                byte_size: 100,
                sensitivity: 'identity_document',
                retain_until: null,
                purged_at: purged ? new Date().toISOString() : null
            })
            .execute()
    }

    function input(overrides: Partial<BookingExportInput> = {}): BookingExportInput {
        return {
            facilityId,
            format: BookingExportFormat.Csv,
            columns: ['requestId'],
            labels: [],
            nameLocale: Locale.EnUs,
            ...overrides
        }
    }

    async function exportedIds(from: string, to: string): Promise<string[]> {
        const result = await bookingExportService.exportBookings(input({ from, to }), owner, 'test|owner')
        expect(result.hasErrors).toBe(false)
        return csvRows(result.data.contentBase64).slice(1).map(row => row[0] ?? '')
    }

    describe('columns', () => {
        it('lists request columns, then answers with medical ones marked, and never a file field', async () => {
            const result = await bookingExportService.listBookingExportColumns(facilityId, staff)
            expect(result.hasErrors).toBe(false)
            const ids = result.data.map(column => column.id)
            expect(ids.slice(0, 3)).toEqual(['requestId', 'status', 'requestedAt'])
            expect(ids).toContain('documentProvided')
            expect(ids).toContain('answer.email')
            expect(ids).not.toContain('answer.insuranceDocument')
            expect(ids).not.toContain('answer.selfie')
            expect(result.data.find(column => column.id === 'answer.reason')?.group)
                .toBe(BookingExportColumnGroup.Medical)
            expect(result.data.find(column => column.id === 'answer.email')?.group)
                .toBe(BookingExportColumnGroup.Answer)
            // The name comes first among the answers, as the request detail shows it.
            expect(ids.find(id => id.startsWith('answer.'))).toBe('answer.fullName')
        })
    })

    describe('who can export', () => {
        it('lets the owner and staff export their own clinic', async () => {
            await storeRequest(japan('2030-01-10T10:00'))
            for (const access of [owner, staff]) {
                const result = await bookingExportService.exportBookings(input(), access, 'test|member')
                expect(result.hasErrors).toBe(false)
                expect(result.data.rowCount).toBeGreaterThan(0)
            }
        })

        it('reads as not found for staff of another clinic and for an admin who is not a member (#192)', async () => {
            const outsider = memberOf(otherFacilityId, MEMBERSHIP_ROLE.STAFF)
            const admin: BookingAccess = { isAdmin: true, memberships: new Map() }
            for (const access of [outsider, admin]) {
                const file = await bookingExportService.exportBookings(input(), access, 'test|outsider')
                expect(file.errors?.[0]?.errorCode).toBe(ErrorCode.NOT_FOUND)
                const columns = await bookingExportService.listBookingExportColumns(facilityId, access)
                expect(columns.errors?.[0]?.errorCode).toBe(ErrorCode.NOT_FOUND)
            }
        })

        it('never puts another clinic\'s requests in the file', async () => {
            const foreign = await storeRequest(japan('2030-01-10T11:00'), { target: otherFacilityId })
            const result = await bookingExportService.exportBookings(input(), owner, 'test|owner')
            expect(Buffer.from(result.data.contentBase64, 'base64').toString('utf8')).not.toContain(foreign)
        })
    })

    describe('period', () => {
        it('takes whole Japan days of appointment start, at both ends', async () => {
            const beforeFirst = await storeRequest(japan('2030-02-28T23:30'))
            const firstMinute = await storeRequest(japan('2030-03-01T00:00'))
            const lastEvening = await storeRequest(japan('2030-03-02T23:30'))
            const afterLast = await storeRequest(japan('2030-03-03T00:00'))

            const ids = await exportedIds('2030-03-01', '2030-03-02')
            expect(ids).toContain(firstMinute)
            expect(ids).toContain(lastEvening)
            expect(ids).not.toContain(beforeFirst)
            expect(ids).not.toContain(afterLast)
        })

        it('takes one day when from and to are the same', async () => {
            const morning = await storeRequest(japan('2030-04-05T00:30'))
            const nextDay = await storeRequest(japan('2030-04-06T00:30'))
            const ids = await exportedIds('2030-04-05', '2030-04-05')
            expect(ids).toEqual([morning])
            expect(ids).not.toContain(nextDay)
        })

        it('refuses one end alone, a day that does not exist, and an end before the start', async () => {
            for (const period of [
                { from: '2030-03-01' },
                { from: '2030-02-30', to: '2030-03-01' },
                { from: '2030-03-02', to: '2030-03-01' }
            ]) {
                const result = await bookingExportService.exportBookings(input(period), owner, 'test|owner')
                expect(result.errors?.[0]).toMatchObject({ field: 'from', errorCode: ErrorCode.INVALID_INPUT })
            }
        })
    })

    describe('what the file holds', () => {
        it('labels headings and values with the text the site sent, and writes Japan times', async () => {
            const id = await storeRequest(japan('2030-05-01T09:00'), { answers: { consultationLanguage: 'ja' } })
            const result = await bookingExportService.exportBookings(input({
                from: '2030-05-01',
                to: '2030-05-01',
                columns: ['requestId', 'status', 'startsAt', 'durationMinutes', 'languages', 'answer.consultationLanguage'],
                labels: [
                    { key: 'clinicDashboard.export.columns.status', text: '状態' },
                    { key: 'bookingDashboard.appointmentStatus.confirmed', text: '確定' },
                    { key: 'bookingPage.options.consultationLanguage.ja', text: '日本語' }
                ],
                nameLocale: Locale.JaJp
            }), owner, 'test|owner')
            const rows = csvRows(result.data.contentBase64)
            // A heading the site did not send prints the column id.
            expect(rows[0]).toEqual([
                'requestId', '状態', 'startsAt', 'durationMinutes', 'languages', 'answer.consultationLanguage'
            ])
            expect(rows[1]).toEqual([id, '確定', '2030-05-01 09:00', '30', '英語、日本語', '日本語'])
        })

        it('leaves purged answers blank and counts only uploads that are still kept', async () => {
            const purged = await storeRequest(japan('2030-06-01T10:00'), { purged: true })
            const kept = await storeRequest(japan('2030-06-01T11:00'))
            const gone = await storeRequest(japan('2030-06-01T12:00'))
            await storeUpload(kept, false)
            await storeUpload(gone, true)

            const result = await bookingExportService.exportBookings(input({
                from: '2030-06-01',
                to: '2030-06-01',
                columns: ['requestId', 'answer.fullName', 'answer.reason', 'documentProvided']
            }), owner, 'test|owner')
            const byId = new Map(csvRows(result.data.contentBase64).slice(1).map(row => [row[0], row.slice(1)]))
            expect(byId.get(purged)).toEqual(['', '', 'no'])
            expect(byId.get(kept)).toEqual([patient.fullName, patient.reason, 'yes'])
            expect(byId.get(gone)).toEqual([patient.fullName, patient.reason, 'no'])
            expect(Buffer.from(result.data.contentBase64, 'base64').toString('utf8')).not.toContain(uploadFileName)
        })

        it('escapes answers that start like a formula', async () => {
            const formulas = ['=HYPERLINK("http://x")', '+1', '-2+3', '@SUM(A1)']
            for (const [index, reason] of formulas.entries()) {
                await storeRequest(japan(`2030-07-01T1${index}:00`), { answers: { reason } })
            }
            const result = await bookingExportService.exportBookings(input({
                from: '2030-07-01',
                to: '2030-07-01',
                columns: ['answer.reason']
            }), owner, 'test|owner')
            const reasons = csvRows(result.data.contentBase64).slice(1).map(row => row[0])
            expect(reasons.sort()).toEqual(formulas.map(reason => `'${reason}`).sort())
        })

        it('refuses a column this clinic does not offer', async () => {
            const result = await bookingExportService.exportBookings(input({ columns: ['answer.myNumber'] }), owner)
            expect(result.errors?.[0]).toMatchObject({ field: 'columns', errorCode: ErrorCode.INVALID_INPUT })
        })

        it('builds an Excel workbook whose text cells are never formulas', async () => {
            await storeRequest(japan('2030-08-01T10:00'), { answers: { reason: '=1+1 & <b>' } })
            const result = await bookingExportService.exportBookings(input({
                format: BookingExportFormat.Xlsx,
                from: '2030-08-01',
                to: '2030-08-01',
                columns: ['answer.reason', 'durationMinutes']
            }), owner, 'test|owner')
            expect(result.data.fileName).toBe('bookings-2030-08-01-to-2030-08-01.xlsx')
            const files = unzipSync(Buffer.from(result.data.contentBase64, 'base64'))
            expect(Object.keys(files)).toContain('xl/workbook.xml')
            const sheet = strFromU8(files['xl/worksheets/sheet1.xml'] ?? new Uint8Array())
            expect(sheet).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">=1+1 &amp; &lt;b&gt;</t></is></c>')
            expect(sheet).toContain('<c r="B2"><v>30</v></c>')
            expect(sheet).not.toContain('<f>')
        })

        it('stops at 1000 requests and says it was cut short', async () => {
            const submissions = await db.insertInto('booking_submissions')
                .values(Array.from({ length: bookingExportService.EXPORT_MAX_ROWS + 1 }, () => ({
                    facility_id: otherFacilityId,
                    clinic_site_id: null,
                    form_definition_id: SHOWCASE_BOOKING_FORM_ID,
                    form_version: 4,
                    locale: 'en-US',
                    answers: asJsonb({ email: faker.internet.exampleEmail() }),
                    status: 'received'
                })))
                .returning('id')
                .execute()
            expect(submissions).toHaveLength(bookingExportService.EXPORT_MAX_ROWS + 1)

            const result = await bookingExportService.exportBookings(
                input({ facilityId: otherFacilityId }),
                memberOf(otherFacilityId, MEMBERSHIP_ROLE.OWNER),
                'test|owner'
            )
            expect(result.data.rowCount).toBe(bookingExportService.EXPORT_MAX_ROWS)
            expect(result.data.truncated).toBe(true)
        })
    })

    it('logs who exported which columns and how many rows, never a patient field', async () => {
        const loggedEmail = faker.internet.exampleEmail()
        await storeRequest(japan('2030-09-01T10:00'), { answers: { email: loggedEmail } })
        const info = vi.spyOn(logger, 'info')

        const result = await bookingExportService.exportBookings(input({
            from: '2030-09-01',
            to: '2030-09-01',
            columns: ['requestId', 'answer.email', 'answer.fullName', 'answer.reason']
        }), staff, 'test|staff')
        expect(result.hasErrors).toBe(false)
        // winston types info() by its single-object overload; the service calls (message, meta).
        const calls: unknown[][] = info.mock.calls
        const meta = calls.map(args => args[1]).find(item =>
            typeof item === 'object' && item !== null && 'type' in item && item.type === 'bookingExport')
        expect(meta).toMatchObject({
            facilityId,
            format: BookingExportFormat.Csv,
            from: '2030-09-01',
            to: '2030-09-01',
            columns: 'requestId,answer.email,answer.fullName,answer.reason',
            rowCount: 1,
            truncated: false,
            actor: 'test|staff'
        })
        const logged = JSON.stringify(calls)
        for (const value of [loggedEmail, patient.fullName, patient.phone, patient.reason]) {
            expect(logged).not.toContain(value)
        }
    })
})

describe('export cells', () => {
    it('quotes every CSV cell and neutralises formula starts', () => {
        expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"')
        expect(csvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"')
        expect(csvCell('+81 90')).toBe('"\'+81 90"')
        expect(csvCell('-1')).toBe('"\'-1"')
        expect(csvCell('plain')).toBe('"plain"')
        expect(csvCell(null)).toBe('""')
        expect(csvCell(30)).toBe('"30"')
    })

    it('names spreadsheet columns past Z', () => {
        expect([0, 25, 26, 51, 52, 701, 702].map(columnLetters)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA'])
    })

    it('reads a Japan day as midnight in Japan', () => {
        const { start, end } = bookingExportService.japanDayBounds('2030-03-01', '2030-03-02')
        expect(start.toISOString()).toBe('2030-02-28T15:00:00.000Z')
        expect(end.toISOString()).toBe('2030-03-02T15:00:00.000Z')
    })
})
