import { ErrorCode, type Result } from '../result.js'
import { PHONE_FIELD_ID } from './formDefinitions.js'

/** Refusals shared by submitBooking and requestBookingSmsCode. The client reads the code. */

function refusal(field: string, errorCode: ErrorCode, httpStatus: number): Result<never> {
    return { data: undefined as never, hasErrors: true, errors: [{ field, errorCode, httpStatus }] }
}

export const SMS_NOT_OFFERED = refusal('smsOptIn', ErrorCode.SMS_NOT_OFFERED, 400)
export const SMS_PHONE_NOT_MOBILE = refusal(PHONE_FIELD_ID, ErrorCode.SMS_PHONE_NOT_MOBILE, 400)
export const SMS_LIMIT_REACHED = refusal('smsOptIn', ErrorCode.SMS_LIMIT_REACHED, 429)
export const SMS_CODE_REQUIRED = refusal('smsCode', ErrorCode.SMS_CODE_REQUIRED, 400)
export const SMS_CODE_INVALID = refusal('smsCode', ErrorCode.SMS_CODE_INVALID, 400)
export const SMS_CODE_EXPIRED = refusal('smsCode', ErrorCode.SMS_CODE_EXPIRED, 400)
export const SMS_CODE_NOT_SENT = refusal(PHONE_FIELD_ID, ErrorCode.SMS_CODE_NOT_SENT, 502)
