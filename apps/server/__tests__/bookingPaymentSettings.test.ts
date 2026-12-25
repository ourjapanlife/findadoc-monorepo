import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ensureBookingPlan } from '../src/listing/bookingPlans.js'
import { faker, fakerJA } from '@faker-js/faker'
import { SESv2Client } from '@aws-sdk/client-sesv2'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
    BookingAppointmentStatus,
    BookingBankAccountType,
    BookingCardPaymentMode,
    BookingSubmissionStatus,
    type UpdateBookingPaymentSettingsInput
} from '@findadoc/graphql'
import type { BookingAccess } from '../src/booking/access.js'
import { SHOWCASE_BOOKING_FORM_ID } from '../src/booking/formDefinitions.js'
import * as notifications from '../src/booking/notifications.js'
import { PAYPAY_QR_CONTENT_ID } from '../src/booking/paymentEmailCopy.js'
import { bookOrigin } from '../src/booking/links.js'
import * as paymentEmail from '../src/booking/paymentEmail.js'
import { pendingPaymentEmail } from '../src/booking/paymentEmail.js'
import { toSmsE164 } from '../src/booking/smsPhone.js'
import { createSmsVerification, generateSmsCode } from '../src/booking/smsVerification.js'
import { writeEmailPreview, writeSmsPreview } from '../src/email/emailPreview.js'
import { sendTransactionalEmail } from '../src/email/sesClient.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { db } from '../src/kyselyClient.js'
import { logger } from '../src/logger.js'
import { ErrorCode } from '../src/result.js'
import * as availabilityService from '../src/services/availabilityService.js'
import * as bookingService from '../src/services/bookingService.js'
import * as clinicAccessService from '../src/services/clinicAccessService.js'
import * as facilityService from '../src/services/facilityService.js'
import * as paymentSettingsService from '../src/services/paymentSettingsService.js'
import {
    PAYMENT_QR_MAX_BYTES,
    imageTypeFromBytes,
    isPaymentQrKeyFor,
    paymentQrObjectKey
} from '../src/storage/clinicAssetStorage.js'
import { isSafeBookingObjectKey, isSafeLocalObjectKey, storeLocalBookingUpload } from '../src/storage/objectStorage.js'
import { isHttpsUrl, validatePaymentSettings } from '../src/validation/validatePaymentSettings.js'
import * as archiveService from '../src/services/archiveService.js'
import { fakePatient } from './fixtures/fakePatient.js'
import { removeTestFacility } from './fixtures/removeTestFacility.js'

const API = 'http://127.0.0.1:4000'
// An admin who is also the clinic owner of the clinics under test. Being an admin alone reads no booking.
const adminOwner: BookingAccess = { isAdmin: true, memberships: new Map() }
const memberOf = (facilityId: string, role: 'owner' | 'staff'): BookingAccess => ({
    isAdmin: false,
    memberships: new Map([[facilityId, role]])
})

// The smallest valid-looking headers for each type. The server reads only the first bytes.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0])
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')])

// The clinic's bank account. The emails must show these values as saved.
const BANK = {
    name: `${fakerJA.location.city()}銀行`,
    branch: `${fakerJA.location.city()}支店`,
    accountNumber: faker.string.numeric(7),
    holder: fakerJA.company.name()
}

function settingsInput(
    facilityId: string,
    overrides: Partial<UpdateBookingPaymentSettingsInput> = {}
): UpdateBookingPaymentSettingsInput {
    return {
        facilityId,
        cardMode: BookingCardPaymentMode.FixedLink,
        cardUrl: 'https://example.com/pay',
        bankName: BANK.name,
        bankBranch: BANK.branch,
        bankAccountType: BookingBankAccountType.Ordinary,
        bankAccountNumber: BANK.accountNumber,
        bankAccountHolder: BANK.holder,
        feeJpy: 5000,
        ...overrides
    }
}

async function storedQr(facilityId: string, bytes: Buffer, type: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png') {
    const key = paymentQrObjectKey(facilityId, crypto.randomUUID(), type)
    await storeLocalBookingUpload(key, bytes, type)
    return key
}

describe('payment settings validation', () => {
    const facilityId = faker.string.uuid()

    it('accepts https only for the card link', () => {
        expect(isHttpsUrl('https://example.com/pay')).toBe(true)
        const refused = [
            'http://example.com/pay',
            'javascript:alert(1)',
            'data:text/html,hi',
            'example.com',
            'https://user:pass@example.com/',
            `https://example.com/${'a'.repeat(2048)}`
        ]
        for (const url of refused) {
            expect(isHttpsUrl(url), url).toBe(false)
        }
        expect(validatePaymentSettings(settingsInput(facilityId, { cardUrl: 'http://example.com' })))
            .toEqual({ error: { field: 'cardUrl', errorCode: ErrorCode.INVALID_WEBSITE } })
    })

    it('stores the link as the parser writes it, so an upper-case scheme still meets the database check', () => {
        const checked = validatePaymentSettings(settingsInput(facilityId, { cardUrl: ' HTTPS://Example.com/Pay?x=1 ' }))
        expect('value' in checked && checked.value.cardUrl).toBe('https://example.com/Pay?x=1')
        const pasted = validatePaymentSettings(settingsInput(facilityId, { cardUrl: 'https://example.com/p\tay' }))
        expect('value' in pasted && pasted.value.cardUrl).toBe('https://example.com/pay')
    })

    it('requires the card link for a fixed link, but not when staff send it', () => {
        expect(validatePaymentSettings(settingsInput(facilityId, { cardUrl: '  ' })))
            .toEqual({ error: { field: 'cardUrl', errorCode: ErrorCode.REQUIRED } })
        const byStaff = validatePaymentSettings(settingsInput(facilityId, {
            cardMode: BookingCardPaymentMode.SentByStaff,
            cardUrl: null
        }))
        expect('value' in byStaff && byStaff.value.cardMode).toBe('sent_by_staff')
    })

    it('takes a whole number of yen, zero or more, or no fee', () => {
        expect(validatePaymentSettings(settingsInput(facilityId, { feeJpy: -1 })))
            .toEqual({ error: { field: 'feeJpy', errorCode: ErrorCode.NEGATIVE_NUMBER } })
        expect(validatePaymentSettings(settingsInput(facilityId, { feeJpy: 1.5 })))
            .toEqual({ error: { field: 'feeJpy', errorCode: ErrorCode.INVALID_INPUT } })
        for (const feeJpy of [0, null]) {
            const checked = validatePaymentSettings(settingsInput(facilityId, { feeJpy }))
            expect('value' in checked && checked.value.feeJpy).toBe(feeJpy)
        }
    })

    it('checks the account number and the text lengths, and turns blanks into null', () => {
        expect(validatePaymentSettings(settingsInput(facilityId, { bankAccountNumber: '12-345' })))
            .toEqual({ error: { field: 'bankAccountNumber', errorCode: ErrorCode.INVALID_INPUT } })
        expect(validatePaymentSettings(settingsInput(facilityId, { bankName: 'x'.repeat(101) })))
            .toEqual({ error: { field: 'bankName', errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG } })
        const cleared = validatePaymentSettings(settingsInput(facilityId, { bankName: '  ', bankAccountType: null }))
        expect('value' in cleared && cleared.value.bankName).toBeNull()
        expect('value' in cleared && cleared.value.bankAccountType).toBeNull()
    })

    it('refuses a facility id that is not a uuid', () => {
        expect(validatePaymentSettings(settingsInput('not-a-uuid')))
            .toEqual({ error: { field: 'facilityId', errorCode: ErrorCode.INVALID_ID } })
    })
})

describe('clinic asset keys', () => {
    const facilityId = faker.string.uuid()
    const assetId = faker.string.uuid()

    it('builds keys under uploads/clinic that only that facility may use', () => {
        const key = paymentQrObjectKey(facilityId, assetId, 'image/webp')
        expect(key).toBe(`uploads/clinic/${facilityId}/paypay/${assetId}.webp`)
        expect(isPaymentQrKeyFor(facilityId, key)).toBe(true)
        expect(isPaymentQrKeyFor(faker.string.uuid(), key)).toBe(false)
        expect(isPaymentQrKeyFor(facilityId, `uploads/clinic/${facilityId}/paypay/../x.png`)).toBe(false)
        expect(isPaymentQrKeyFor(facilityId, `uploads/clinic/${facilityId}/logo/${assetId}.png`))
            .toBe(false)
    })

    it('lets the local store take clinic keys, which stay outside the booking purge', () => {
        const key = paymentQrObjectKey(facilityId, assetId, 'image/png')
        expect(isSafeLocalObjectKey(key)).toBe(true)
        expect(isSafeBookingObjectKey(key)).toBe(false)
        expect(isSafeLocalObjectKey('uploads/other/x/y/z.png')).toBe(false)
    })

    it('reads the image type from the bytes, not the name', () => {
        expect(imageTypeFromBytes(PNG)).toBe('image/png')
        expect(imageTypeFromBytes(JPEG)).toBe('image/jpeg')
        expect(imageTypeFromBytes(WEBP)).toBe('image/webp')
        expect(imageTypeFromBytes(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
        expect(imageTypeFromBytes(Buffer.from('%PDF-1.7'))).toBeNull()
    })
})

describe('booking payment settings', () => {
    let facilityId = ''
    let otherFacilityId = ''

    beforeAll(async () => {
        for (const assign of [(id: string) => { facilityId = id }, (id: string) => { otherFacilityId = id }]) {
            const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), 'test|moderator')
            expect(created.hasErrors).toBe(false)
            assign(created.data.id)
            adminOwner.memberships.set(created.data.id, 'owner')
        }
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    afterAll(async () => {
        for (const id of [facilityId, otherFacilityId]) {
            await db.deleteFrom('booking_payment_settings').where('facility_id', '=', id).execute()
            await db.deleteFrom('facilities').where('id', '=', id).execute()
        }
    })

    it('lets the owner save and staff read, with no QR at first', async () => {
        const saved = await paymentSettingsService.updateBookingPaymentSettings(
            settingsInput(facilityId),
            memberOf(facilityId, 'owner'),
            API
        )
        expect(saved.hasErrors).toBe(false)
        expect(saved.data).toMatchObject({
            cardMode: BookingCardPaymentMode.FixedLink,
            cardUrl: 'https://example.com/pay',
            bankAccountType: BookingBankAccountType.Ordinary,
            feeJpy: 5000,
            hasPayPayQr: false,
            payPayQrPreviewUrl: null,
            canManage: true
        })

        const read = await paymentSettingsService.getBookingPaymentSettings(facilityId, memberOf(facilityId, 'staff'), API)
        expect(read).toMatchObject({ bankName: BANK.name, canManage: false })
    })

    it('refuses staff and the owner of another clinic, and hides the settings from other clinics', async () => {
        for (const access of [memberOf(facilityId, 'staff'), memberOf(otherFacilityId, 'owner')]) {
            const refused = await paymentSettingsService.updateBookingPaymentSettings(
                settingsInput(facilityId, { feeJpy: 1 }),
                access,
                API
            )
            expect(refused.errors?.[0]).toMatchObject({ field: 'facilityId', errorCode: ErrorCode.FORBIDDEN })
        }
        expect(await paymentSettingsService.getBookingPaymentSettings(facilityId, memberOf(otherFacilityId, 'owner'), API))
            .toBeNull()
        const row = await db.selectFrom('booking_payment_settings').select('fee_jpy')
            .where('facility_id', '=', facilityId).executeTakeFirstOrThrow()
        expect(row.fee_jpy).toBe(5000)
    })

    it('refuses an admin who is not a member of the clinic, and hides the settings (#192)', async () => {
        const admin: BookingAccess = { isAdmin: true, memberships: new Map() }
        const refused = await paymentSettingsService.updateBookingPaymentSettings(
            settingsInput(facilityId, { feeJpy: 1 }),
            admin,
            API
        )
        expect(refused.errors?.[0]).toMatchObject({ field: 'facilityId', errorCode: ErrorCode.FORBIDDEN })
        expect(await paymentSettingsService.getBookingPaymentSettings(facilityId, admin, API)).toBeNull()
        const qr = await paymentSettingsService.createPaymentQrUploadUrl(
            { facilityId, contentType: 'image/png', byteSize: 2048 },
            admin,
            API
        )
        expect(qr.errors?.[0]?.errorCode).toBe(ErrorCode.FORBIDDEN)
    })

    it('lets an admin who owns the clinic save it like any owner', async () => {
        const saved = await paymentSettingsService.updateBookingPaymentSettings(
            settingsInput(otherFacilityId, {
                cardMode: BookingCardPaymentMode.SentByStaff,
                cardUrl: null,
                feeJpy: null
            }),
            adminOwner,
            API
        )
        expect(saved.hasErrors).toBe(false)
        expect(saved.data).toMatchObject({ cardMode: BookingCardPaymentMode.SentByStaff, cardUrl: null, feeJpy: null })
    })

    describe('PayPay QR', () => {
        it('signs an upload for the owner only, for a small PNG, JPEG, or WebP', async () => {
            const owner = memberOf(facilityId, 'owner')
            const signed = await paymentSettingsService.createPaymentQrUploadUrl(
                { facilityId, contentType: 'image/png', byteSize: 2048 },
                owner,
                API
            )
            expect(signed.hasErrors).toBe(false)
            expect(isPaymentQrKeyFor(facilityId, signed.data.objectKey)).toBe(true)
            expect(signed.data.uploadUrl).toContain(`${API}/dev-uploads/`)

            const cases = [
                { input: { facilityId, contentType: 'image/svg+xml', byteSize: 2048 }, access: owner, field: 'contentType' },
                { input: { facilityId, contentType: 'image/png', byteSize: PAYMENT_QR_MAX_BYTES + 1 }, access: owner, field: 'byteSize' },
                { input: { facilityId, contentType: 'image/png', byteSize: 0 }, access: owner, field: 'byteSize' },
                {
                    input: { facilityId, contentType: 'image/png', byteSize: 2048 },
                    access: memberOf(facilityId, 'staff'),
                    field: 'facilityId'
                }
            ]
            for (const { input, access, field } of cases) {
                const refused = await paymentSettingsService.createPaymentQrUploadUrl(input, access, API)
                expect(refused.errors?.[0]?.field, field).toBe(field)
            }
        })

        it('saves an uploaded QR after checking its bytes, and shows a preview link', async () => {
            const key = await storedQr(facilityId, PNG)
            const saved = await paymentSettingsService.updateBookingPaymentSettings(
                settingsInput(facilityId, { payPayQrObjectKey: key }),
                memberOf(facilityId, 'owner'),
                API
            )
            expect(saved.hasErrors).toBe(false)
            expect(saved.data.hasPayPayQr).toBe(true)
            expect(saved.data.payPayQrPreviewUrl).toBe(`${API}/dev-uploads/${encodeURIComponent(key)}`)

            // Saving the form again without a new key keeps the QR.
            const again = await paymentSettingsService.updateBookingPaymentSettings(
                settingsInput(facilityId, { feeJpy: 6000 }),
                memberOf(facilityId, 'owner'),
                API
            )
            expect(again.data.hasPayPayQr).toBe(true)
        })

        it('refuses a QR that is not an image, too large, missing, or another clinic\'s', async () => {
            const notImage = await storedQr(facilityId, Buffer.from('<svg/>'))
            const wrongType = await storedQr(facilityId, JPEG, 'image/png')
            const tooLarge = await storedQr(facilityId, Buffer.concat([PNG, Buffer.alloc(PAYMENT_QR_MAX_BYTES)]))
            const missing = paymentQrObjectKey(facilityId, crypto.randomUUID(), 'image/png')
            const otherClinic = await storedQr(otherFacilityId, PNG)
            for (const key of [notImage, wrongType, tooLarge, missing, otherClinic]) {
                const refused = await paymentSettingsService.updateBookingPaymentSettings(
                    settingsInput(facilityId, { payPayQrObjectKey: key }),
                    memberOf(facilityId, 'owner'),
                    API
                )
                expect(refused.errors?.[0]).toMatchObject({
                    field: 'payPayQrObjectKey',
                    errorCode: ErrorCode.PAYMENT_QR_INVALID
                })
            }
        })

        it('removes the QR when asked', async () => {
            const removed = await paymentSettingsService.updateBookingPaymentSettings(
                settingsInput(facilityId, { removePayPayQr: true }),
                memberOf(facilityId, 'owner'),
                API
            )
            expect(removed.data.hasPayPayQr).toBe(false)
        })
    })

    describe('the pending-payment email', () => {
        const base = {
            locale: 'en-US',
            clinicName: faker.company.name(),
            startsAt: faker.date.soon({ days: 30 }),
            durationMinutes: 30,
            reference: 'booking-1',
            manageUrl: 'https://book.findadoc.jp/manage#token'
        }

        it('attaches the clinic QR inline for PayPay, and only for PayPay', async () => {
            const key = await storedQr(facilityId, PNG)
            await paymentSettingsService.updateBookingPaymentSettings(
                settingsInput(facilityId, { payPayQrObjectKey: key, feeJpy: 3000 }),
                adminOwner,
                API
            )

            const payPay = await pendingPaymentEmail({ ...base, facilityId, paymentAnswer: 'payPay' })
            expect(payPay.inlineAttachments).toEqual([{
                contentId: PAYPAY_QR_CONTENT_ID,
                fileName: 'paypay-qr.png',
                contentType: 'image/png',
                content: PNG
            }])
            expect(payPay.htmlBody).toContain(`cid:${PAYPAY_QR_CONTENT_ID}`)
            expect(payPay.textBody).toContain('Initial fee: ¥3,000')

            const bank = await pendingPaymentEmail({ ...base, facilityId, paymentAnswer: 'bankTransfer' })
            expect(bank.inlineAttachments).toBeUndefined()
            expect(bank.textBody).toContain(`口座番号: ${BANK.accountNumber}`)
        })

        it('falls back when the clinic saved no settings, or the answer is not a method', async () => {
            const facility = await facilityService.createFacility(generateRandomCreateFacilityInput(), 'test|moderator')
            const unset = await pendingPaymentEmail({ ...base, facilityId: facility.data.id, paymentAnswer: 'payPay' })
            expect(unset.textBody).toContain('The clinic will contact you with payment instructions.')
            expect(unset.inlineAttachments).toBeUndefined()
            await db.deleteFrom('facilities').where('id', '=', facility.data.id).execute()

            const unknown = await pendingPaymentEmail({ ...base, facilityId, paymentAnswer: 'cash' })
            expect(unknown.textBody).not.toContain('Payment method')
            expect(unknown.textBody).toContain('The clinic will contact you with payment instructions.')
        })
    })

    it('saves an upper-case https link instead of failing on the database check', async () => {
        const saved = await paymentSettingsService.updateBookingPaymentSettings(
            settingsInput(otherFacilityId, { cardUrl: 'HTTPS://EXAMPLE.COM/pay' }),
            adminOwner,
            API
        )
        expect(saved.hasErrors).toBe(false)
        expect(saved.data.cardUrl).toBe('https://example.com/pay')
    })

    it('is kept when the facility is archived, so unarchiving restores it', async () => {
        const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), 'test|moderator')
        const id = created.data.id
        adminOwner.memberships.set(id, 'owner')
        await paymentSettingsService.updateBookingPaymentSettings(settingsInput(id), adminOwner, API)

        const archived = await archiveService.archiveFacility(id, faker.lorem.sentence(), 'test|moderator')
        expect(archived.hasErrors).toBe(false)
        const rows = await db.selectFrom('booking_payment_settings').select('facility_id')
            .where('facility_id', '=', id).execute()
        expect(rows).toEqual([{ facility_id: id }])
        await removeTestFacility(id)
    })
})

describe('inline attachments when SES is not configured', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('logs how many attachments and their types, never a name or a key', async () => {
        const to = faker.internet.exampleEmail()
        const info = vi.spyOn(logger, 'info').mockImplementation(() => logger)
        const result = await sendTransactionalEmail({
            to,
            subject: 'Subject',
            textBody: 'Body',
            htmlBody: `<img src="cid:${PAYPAY_QR_CONTENT_ID}">`,
            bookingId: 'booking-1',
            inlineAttachments: [{
                contentId: PAYPAY_QR_CONTENT_ID,
                fileName: 'paypay-qr.png',
                contentType: 'image/png',
                content: PNG
            }]
        })
        expect(result).toBe('logged')
        const logged = JSON.stringify(info.mock.calls)
        expect(logged).toContain('"inlineAttachments":1')
        expect(logged).toContain('image/png')
        expect(logged).not.toContain('paypay-qr.png')
        expect(logged).not.toContain('uploads/clinic')
        expect(logged).not.toContain(to)
    })

    it('never logs the subject or the body, which hold the clinic and the patient\'s links', async () => {
        const subject = faker.lorem.words(4)
        const textBody = `${faker.lorem.sentence()} https://book.findadoc.jp/manage#${faker.string.alphanumeric(43)}`
        const info = vi.spyOn(logger, 'info').mockImplementation(() => logger)
        await sendTransactionalEmail({ to: faker.internet.exampleEmail(), subject, textBody, bookingId: 'booking-1' })
        const logged = JSON.stringify(info.mock.calls)
        expect(logged).toContain('booking-1')
        expect(logged).not.toContain(subject)
        expect(logged).not.toContain(textBody)
        expect(logged).not.toContain('manage#')
    })

    it('writes a text message preview named by booking id only', async () => {
        const root = await mkdtemp(join(tmpdir(), 'sms-preview-'))
        const body = faker.lorem.sentence()
        try {
            const bodyPath = await writeSmsPreview('booking-1', body, root)
            expect(await readFile(bodyPath, 'utf8')).toBe(`${body}\n`)
            const [folder] = await readdir(root)
            expect(folder).toContain('booking-1')
            expect(folder?.endsWith('-sms')).toBe(true)
        } finally {
            await rm(root, { recursive: true, force: true })
        }
    })

    it('writes a browser preview with the cid image beside it', async () => {
        const root = await mkdtemp(join(tmpdir(), 'email-preview-'))
        const to = faker.internet.exampleEmail()
        try {
            const indexPath = await writeEmailPreview({
                to,
                subject: 'Subject',
                textBody: 'Body',
                htmlBody: `<p><img src="cid:${PAYPAY_QR_CONTENT_ID}"></p>`,
                bookingId: 'booking-1',
                inlineAttachments: [{
                    contentId: PAYPAY_QR_CONTENT_ID,
                    fileName: 'paypay-qr.png',
                    contentType: 'image/png',
                    content: PNG
                }]
            }, root)
            const html = await readFile(indexPath, 'utf8')
            expect(html).toContain('<img src="0-paypay-qr.png">')
            const [folder] = await readdir(root)
            expect(folder).toContain('booking-1')
            expect(folder).not.toContain(to.split('@')[0])
            expect(await readFile(join(root, folder ?? '', '0-paypay-qr.png'))).toEqual(PNG)
        } finally {
            await rm(root, { recursive: true, force: true })
        }
    })
})

describe('submitting an online consult request', () => {
    let facilityId = ''
    const day = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000)
    day.setUTCHours(1, 0, 0, 0)
    const iso = (minutes: number) => new Date(day.getTime() + minutes * 60 * 1000).toISOString()

    beforeAll(async () => {
        const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), 'test|moderator')
        expect(created.hasErrors).toBe(false)
        facilityId = created.data.id
        adminOwner.memberships.set(facilityId, 'owner')
        // An admin sets the clinic up for booking with a plan (docs/listing-claims.md).
        await ensureBookingPlan(facilityId, null)
        const settings = await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [30],
            formDefinitionIds: [SHOWCASE_BOOKING_FORM_ID]
        }, adminOwner)
        expect(settings.hasErrors).toBe(false)
        const payment = await paymentSettingsService.updateBookingPaymentSettings(
            settingsInput(facilityId),
            adminOwner,
            API
        )
        expect(payment.hasErrors).toBe(false)
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    afterAll(async () => {
        await db.deleteFrom('booking_appointments').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_uploads').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_submissions').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('clinic_availability_windows').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_settings').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_payment_settings').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('facilities').where('id', '=', facilityId).execute()
    })

    /** A file upload as the browser does it: a signed target, then the bytes in the local store. */
    async function uploaded(fieldId: string): Promise<string> {
        const signed = await bookingService.createBookingUploadUrl({
            clinicSiteId: facilityId,
            formDefinitionId: SHOWCASE_BOOKING_FORM_ID,
            fieldId,
            contentType: 'image/jpeg',
            fileName: faker.system.commonFileName('jpg'),
            byteSize: JPEG.byteLength
        }, API)
        expect(signed.hasErrors).toBe(false)
        await storeLocalBookingUpload(signed.data.objectKey, JPEG, 'image/jpeg')
        return signed.data.uploadId
    }

    it('starts pending payment and sends the payment email, not the plain receipt', async () => {
        await availabilityService.createClinicAvailabilityWindow(
            { clinicSiteId: facilityId, startsAt: iso(0), endsAt: iso(30) },
            'test|staff',
            adminOwner
        )
        const notice = vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)
        const patient = fakePatient()

        const submitted = await bookingService.submitBooking({
            clinicSiteId: facilityId,
            formDefinitionId: SHOWCASE_BOOKING_FORM_ID,
            formVersion: 4,
            locale: 'en-US',
            answers: [
                { fieldId: 'email', value: patient.email },
                { fieldId: 'phone', value: patient.phone },
                { fieldId: 'fullName', value: patient.fullName },
                { fieldId: 'dateOfBirth', value: faker.date.birthdate().toISOString().slice(0, 10) },
                { fieldId: 'gender', value: 'female' },
                { fieldId: 'addressInJapan', value: faker.location.streetAddress() },
                { fieldId: 'japaneseLevel', value: 'little' },
                { fieldId: 'consultationLanguage', value: 'ne' },
                { fieldId: 'reason', value: patient.reason },
                { fieldId: 'insuranceType', value: 'insuranceCard' },
                { fieldId: 'insuranceDocument', uploadId: await uploaded('insuranceDocument') },
                { fieldId: 'selfie', uploadId: await uploaded('selfie') },
                { fieldId: 'paymentMethod', value: 'bankTransfer' }
            ],
            startsAt: iso(0),
            durationMinutes: 30,
            confirmedInJapan: true,
            healthDataConsent: true
        })
        expect(submitted.errors).toBeUndefined()
        expect(submitted.data.appointmentStatus).toBe(BookingAppointmentStatus.PendingPayment)

        const patientNotice = notice.mock.calls.map(([call]) => call).find(call => call.to === patient.email)
        expect(patientNotice?.email.subject).toMatch(/^Payment needed to confirm your appointment · /)
        expect(patientNotice?.email.textBody).toContain('Payment method: Bank transfer')
        expect(patientNotice?.email.textBody).toContain('Initial fee: ¥5,000')
        expect(patientNotice?.email.textBody).toContain(`口座番号: ${BANK.accountNumber}`)
        expect(patientNotice?.email.textBody).not.toContain('https://example.com/pay')
        // The manage link is in the book app, not on the site.
        expect(patientNotice?.email.textBody).toContain(`${bookOrigin()}/manage#`)
        expect(patientNotice?.email.textBody).not.toContain('/book/manage')
    })

    it('starts the text and the clinic notice while the payment email is still being built', async () => {
        await availabilityService.createClinicAvailabilityWindow(
            { clinicSiteId: facilityId, startsAt: iso(60), endsAt: iso(90) },
            'test|staff',
            adminOwner
        )
        process.env.SMS_ENABLED = 'true'
        // Outside the try, so cleanup frees a held email even when an assertion fails.
        let release: () => void = () => undefined
        try {
            await clinicAccessService.setBookingSms({ facilityId, offersSms: true }, adminOwner)
            const patient = fakePatient()
            const e164 = toSmsE164(patient.phone)
            expect(e164).not.toBeNull()
            const smsCode = generateSmsCode()
            const { id: smsVerificationId } = await createSmsVerification({
                facilityId, e164: e164 ?? '', code: smsCode, now: new Date()
            })

            const real = paymentEmail.pendingPaymentEmail
            const held = new Promise<void>(resolve => {
                release = resolve
            })
            const built = vi.spyOn(paymentEmail, 'pendingPaymentEmail')
                .mockImplementation(async input => {
                    await held
                    return real(input)
                })
            const sms = vi.spyOn(notifications, 'sendBookingSms').mockResolvedValue(true)
            const clinic = vi.spyOn(notifications, 'noticeClinic').mockResolvedValue(undefined)
            const notice = vi.spyOn(notifications, 'sendBookingNotice').mockResolvedValue(true)

            const submitting = bookingService.submitBooking({
                clinicSiteId: facilityId,
                formDefinitionId: SHOWCASE_BOOKING_FORM_ID,
                formVersion: 4,
                locale: 'en-US',
                answers: [
                    { fieldId: 'email', value: patient.email },
                    { fieldId: 'phone', value: patient.phone },
                    { fieldId: 'fullName', value: patient.fullName },
                    { fieldId: 'dateOfBirth', value: faker.date.birthdate().toISOString().slice(0, 10) },
                    { fieldId: 'gender', value: 'female' },
                    { fieldId: 'addressInJapan', value: faker.location.streetAddress() },
                    { fieldId: 'japaneseLevel', value: 'little' },
                    { fieldId: 'consultationLanguage', value: 'ne' },
                    { fieldId: 'reason', value: patient.reason },
                    { fieldId: 'insuranceType', value: 'insuranceCard' },
                    { fieldId: 'insuranceDocument', uploadId: await uploaded('insuranceDocument') },
                    { fieldId: 'selfie', uploadId: await uploaded('selfie') },
                    { fieldId: 'paymentMethod', value: 'bankTransfer' }
                ],
                startsAt: iso(60),
                durationMinutes: 30,
                confirmedInJapan: true,
                healthDataConsent: true,
                smsOptIn: true,
                smsVerificationId,
                smsCode
            })

            await vi.waitFor(() => expect(built).toHaveBeenCalled())
            await vi.waitFor(() => {
                expect(sms).toHaveBeenCalledTimes(1)
                expect(clinic).toHaveBeenCalledTimes(1)
            })
            expect(notice).not.toHaveBeenCalled()

            release()
            const submitted = await submitting
            expect(submitted.errors).toBeUndefined()
            expect(submitted.data.appointmentStatus).toBe(BookingAppointmentStatus.PendingPayment)
            expect(submitted.data.status).toBe(BookingSubmissionStatus.Notified)
            expect(notice.mock.calls[0]?.[0].email.subject).toMatch(/^Payment needed to confirm your appointment · /)
        } finally {
            release()
            await clinicAccessService.setBookingSms({ facilityId, offersSms: false }, adminOwner)
            delete process.env.SMS_ENABLED
        }
    })
})

describe('inline attachments through SES', () => {
    const before = process.env.SES_FROM_ADDRESS

    afterEach(() => {
        vi.restoreAllMocks()
        if (before === undefined) {
            delete process.env.SES_FROM_ADDRESS
        } else {
            process.env.SES_FROM_ADDRESS = before
        }
    })

    it('sends the QR as an INLINE attachment with its content id', async () => {
        process.env.SES_FROM_ADDRESS = faker.internet.exampleEmail()
        const send = vi.spyOn(SESv2Client.prototype, 'send').mockImplementation(async () => ({}))
        const result = await sendTransactionalEmail({
            to: faker.internet.exampleEmail(),
            subject: 'Subject',
            textBody: 'Body',
            htmlBody: `<img src="cid:${PAYPAY_QR_CONTENT_ID}">`,
            inlineAttachments: [{
                contentId: PAYPAY_QR_CONTENT_ID,
                fileName: 'paypay-qr.png',
                contentType: 'image/png',
                content: PNG
            }]
        })
        expect(result).toBe('sent')
        expect(send.mock.calls[0]?.[0]).toMatchObject({
            input: {
                Content: {
                    Simple: {
                        Attachments: [{
                            RawContent: PNG,
                            ContentDisposition: 'INLINE',
                            ContentId: PAYPAY_QR_CONTENT_ID,
                            FileName: 'paypay-qr.png',
                            ContentType: 'image/png'
                        }]
                    }
                }
            }
        })
    })
})
