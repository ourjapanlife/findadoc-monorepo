import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import type { Transaction } from 'kysely'
import { db } from '../kyselyClient.js'
import type { Database } from '../typeDefs/kyselyTypes.js'

/**
 * One-time codes that confirm a patient's SMS number before a booking request is stored.
 *
 * The code is six digits, texted to the E.164 number, and good for one request at one clinic.
 * Only its hash is stored. Every check counts as a try, and a code takes MAX_SMS_CODE_ATTEMPTS
 * tries. A row holds the phone number, so the daily purge deletes it after
 * SMS_VERIFICATION_RETENTION_HOURS, used or not. Codes never go in a log or a URL.
 */

/** The SMS text says 10 minutes; change both together. */
export const SMS_CODE_TTL_MINUTES = 10
export const MAX_SMS_CODE_ATTEMPTS = 5
/** Codes one number may be sent in an hour, at any clinic. */
export const MAX_SMS_CODES_PER_PHONE_PER_HOUR = 3
export const SMS_VERIFICATION_RETENTION_HOURS = 24

const SMS_CODE = /^[0-9]{6}$/
const HOUR_MS = 60 * 60 * 1000

type Executor = Pick<typeof db, 'selectFrom' | 'updateTable' | 'deleteFrom' | 'insertInto'>

export type SmsCodeCheck = 'ok' | 'invalid' | 'expired'

/** Six random digits, zero-padded. */
export function generateSmsCode(): string {
    return randomInt(0, 1_000_000).toString().padStart(6, '0')
}

function hashSmsCode(verificationId: string, code: string): string {
    return createHash('sha256').update(`${verificationId}:${code}`).digest('hex')
}

/** The code as the patient typed it, with full-width digits and spaces folded, or null. */
export function normalizeSmsCode(raw: string | null | undefined): string | null {
    if (typeof raw !== 'string') {
        return null
    }
    const folded = raw.normalize('NFKC').replace(/[\s-]/g, '')
    return SMS_CODE.test(folded) ? folded : null
}

/** Codes sent to this number, at any clinic, in the hour before now. */
export async function countRecentSmsCodes(e164: string, now: Date, executor: Executor = db): Promise<number> {
    const row = await executor.selectFrom('booking_sms_verifications')
        .select(eb => eb.fn.countAll<string>().as('count'))
        .where('phone', '=', e164)
        .where('created_date', '>', new Date(now.getTime() - HOUR_MS).toISOString())
        .executeTakeFirstOrThrow()
    return Number(row.count)
}

/** Stores a new code for this clinic and number. Returns the verification id and its expiry. */
export async function createSmsVerification(input: {
    facilityId: string
    e164: string
    code: string
    now: Date
}, executor: Executor = db): Promise<{ id: string, expiresAt: string }> {
    const expiresAt = new Date(input.now.getTime() + SMS_CODE_TTL_MINUTES * 60 * 1000).toISOString()
    // The hash takes the row id, so the id is made here.
    const id = randomUUID()
    await executor.insertInto('booking_sms_verifications')
        .values({
            id,
            facility_id: input.facilityId,
            phone: input.e164,
            code_hash: hashSmsCode(id, input.code),
            expires_at: expiresAt,
            created_date: input.now.toISOString()
        })
        .execute()
    return { id, expiresAt }
}

/**
 * Counts one try against the code, then compares it. Runs on its own, outside the booking
 * transaction, so a wrong try still counts when the booking is refused.
 * 'expired' means ask for a new code: past its time, out of tries, or already used.
 */
export async function checkSmsCode(input: {
    verificationId: string
    facilityId: string
    e164: string
    code: string
    now: Date
}, executor: Executor = db): Promise<SmsCodeCheck> {
    const row = await executor.updateTable('booking_sms_verifications')
        .set(eb => ({ attempts: eb('attempts', '+', 1) }))
        .where('id', '=', input.verificationId)
        .where('facility_id', '=', input.facilityId)
        .where('phone', '=', input.e164)
        .returning(['code_hash', 'attempts', 'expires_at', 'used_at'])
        .executeTakeFirst()
    if (row === undefined) {
        return 'invalid'
    }
    if (row.used_at !== null || row.attempts > MAX_SMS_CODE_ATTEMPTS
        || new Date(row.expires_at).getTime() <= input.now.getTime()) {
        return 'expired'
    }
    const expected = Buffer.from(row.code_hash, 'hex')
    const given = Buffer.from(hashSmsCode(input.verificationId, input.code), 'hex')
    return expected.length === given.length && timingSafeEqual(expected, given) ? 'ok' : 'invalid'
}

/** Marks the code used, inside the booking transaction. False when it was used first or has expired. */
export async function useSmsVerification(
    verificationId: string,
    now: Date,
    transaction: Transaction<Database>
): Promise<boolean> {
    const result = await transaction.updateTable('booking_sms_verifications')
        .set({ used_at: now.toISOString() })
        .where('id', '=', verificationId)
        .where('used_at', 'is', null)
        .where('expires_at', '>', now.toISOString())
        .executeTakeFirst()
    return Number(result.numUpdatedRows) === 1
}

/** Deletes codes older than SMS_VERIFICATION_RETENTION_HOURS. Dry run counts them. */
export async function purgeSmsVerifications(options: {
    write: boolean
    now?: Date
}, executor: Executor = db): Promise<{ smsCodesDeleted: number }> {
    const cutoff = new Date((options.now ?? new Date()).getTime() - SMS_VERIFICATION_RETENTION_HOURS * HOUR_MS)
        .toISOString()
    if (!options.write) {
        const row = await executor.selectFrom('booking_sms_verifications')
            .select(eb => eb.fn.countAll<string>().as('count'))
            .where('created_date', '<=', cutoff)
            .executeTakeFirstOrThrow()
        return { smsCodesDeleted: Number(row.count) }
    }
    const result = await executor.deleteFrom('booking_sms_verifications')
        .where('created_date', '<=', cutoff)
        .executeTakeFirst()
    return { smsCodesDeleted: Number(result.numDeletedRows) }
}
