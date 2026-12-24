import type { BookingSmsCode, RequestBookingSmsCodeInput } from '@findadoc/graphql'
import { isSiteLocale } from '../booking/emailCopy.js'
import { sendBookingSms } from '../booking/notifications.js'
import { offersSms, SMS_BUDGET_LOCK_KEY, smsPhoneNumber, smsRequestBudgetSpent } from '../booking/sms.js'
import { smsCodeText } from '../booking/smsCopy.js'
import {
    SMS_CODE_EXPIRED,
    SMS_CODE_INVALID,
    SMS_CODE_NOT_SENT,
    SMS_CODE_REQUIRED,
    SMS_LIMIT_REACHED,
    SMS_NOT_OFFERED,
    SMS_PHONE_NOT_MOBILE
} from '../booking/smsResults.js'
import {
    checkSmsCode,
    countRecentSmsCodes,
    createSmsVerification,
    generateSmsCode,
    MAX_SMS_CODES_PER_PHONE_PER_HOUR,
    normalizeSmsCode
} from '../booking/smsVerification.js'
import { lockClinicBookings, resolvePublicBookingTarget } from '../booking/target.js'
import { db } from '../kyselyClient.js'
import { errorLogFields, logger } from '../logger.js'
import { ErrorCode, type Result } from '../result.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_PHONE_LENGTH = 40

function invalid(field: string): Result<never> {
    return {
        data: undefined as never,
        hasErrors: true,
        errors: [{ field, errorCode: ErrorCode.INVALID_INPUT, httpStatus: 400 }]
    }
}

/** Stores a code under the shared budget lock, or 'limit' when this number or every clinic has used its share. */
async function storeCode(facilityId: string, e164: string, code: string, now: Date) {
    return db.transaction().execute(async transaction => {
        // Every code request takes this lock, so the counts and the insert are one step.
        await lockClinicBookings(transaction, SMS_BUDGET_LOCK_KEY)
        if (await countRecentSmsCodes(e164, now, transaction) >= MAX_SMS_CODES_PER_PHONE_PER_HOUR) {
            return 'limit' as const
        }
        if (await smsRequestBudgetSpent(transaction, now)) {
            logger.warn('SMS request budget reached', { facilityId })
            return 'limit' as const
        }
        return createSmsVerification({ facilityId, e164, code, now }, transaction)
    })
}

async function sendSmsCode(input: RequestBookingSmsCodeInput): Promise<Result<BookingSmsCode>> {
    const target = await resolvePublicBookingTarget(input.clinicSiteId)
    if (target === undefined) {
        return invalid('clinicSiteId')
    }
    if (target.facilityId === null || !await offersSms(target.facilityId)) {
        return SMS_NOT_OFFERED
    }
    const e164 = smsPhoneNumber(input.phone)
    if (e164 === undefined) {
        return SMS_PHONE_NOT_MOBILE
    }
    const code = generateSmsCode()
    const stored = await storeCode(target.facilityId, e164, code, new Date())
    if (stored === 'limit') {
        return SMS_LIMIT_REACHED
    }
    const sent = await sendBookingSms({ to: e164, bookingId: stored.id, body: smsCodeText(input.locale, code) })
    if (!sent) {
        return SMS_CODE_NOT_SENT
    }
    return { data: { verificationId: stored.id, expiresAt: stored.expiresAt }, hasErrors: false }
}

/**
 * Texts a six-digit code to the patient's mobile, for an SMS booking at a clinic that offers SMS.
 * The code and the number are never returned or logged; the verification id is.
 */
export async function requestBookingSmsCode(input: RequestBookingSmsCodeInput): Promise<Result<BookingSmsCode>> {
    if (input.confirmedInJapan !== true) {
        return invalid('confirmedInJapan')
    }
    if (!isSiteLocale(input.locale)) {
        return invalid('locale')
    }
    if (input.phone.length > MAX_PHONE_LENGTH) {
        return invalid('phone')
    }
    try {
        return await sendSmsCode(input)
    } catch (error) {
        logger.error('requestBookingSmsCode failed', errorLogFields(error))
        return {
            data: undefined as never,
            hasErrors: true,
            errors: [{ field: 'requestBookingSmsCode', errorCode: ErrorCode.SERVER_ERROR, httpStatus: 500 }]
        }
    }
}

/**
 * Refuses an SMS booking without the right code for this clinic and number. Null means the code
 * is good; submitBooking then marks it used in its transaction. Each call counts one try.
 */
export async function smsCodeRefusal(input: {
    verificationId: string | null | undefined
    code: string | null | undefined
    facilityId: string | null
    e164: string
    now: Date
}): Promise<Result<never> | null> {
    const verificationId = input.verificationId?.trim() ?? ''
    const code = normalizeSmsCode(input.code)
    if (verificationId === '' || input.code === null || input.code === undefined || input.code.trim() === '') {
        return SMS_CODE_REQUIRED
    }
    if (!UUID.test(verificationId) || code === null || input.facilityId === null) {
        return SMS_CODE_INVALID
    }
    const check = await checkSmsCode({
        verificationId,
        facilityId: input.facilityId,
        e164: input.e164,
        code,
        now: input.now
    })
    if (check === 'expired') {
        return SMS_CODE_EXPIRED
    }
    return check === 'ok' ? null : SMS_CODE_INVALID
}
