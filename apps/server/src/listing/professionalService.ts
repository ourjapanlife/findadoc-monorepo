import {
    ProfessionalLicenseStatus,
    type DecideProfessionalLicenseInput,
    type ListingChangeRequest,
    type MyProfessionalProfile,
    type ProfessionalLicenseCheck,
    type RequestMyProfileChangeInput,
    type SubmitMyLicenseInput,
    type UpdateMyProfessionalProfileInput
} from '@findadoc/graphql'
import { sql } from 'kysely'
import { db } from '../kyselyClient.js'
import { logger } from '../logger.js'
import { ErrorCode, type Result } from '../result.js'
import { updateHealthcareProfessional } from '../services/healthcareProfessionalService.js'
import { UUID_REGEX } from '../validation/validateFacility.js'
import { validateUpdateProfessionalInput } from '../validation/validationHealthcareProfessional.js'
import type { ListingAccess } from './access.js'
import { createChangeRequest, pendingChangeFor } from './changeRequests.js'
import { boundedText, DECISION_NOTE_MAX } from './claimRules.js'

/**
 * A doctor's own profile (docs/listing-claims.md). A verified clinic's owner invites them, they
 * sign in with that email, and they change their languages, specialties, gender, and note at
 * once. Names and the license go to a moderator, who checks the license in the MHLW search.
 */

export const LICENSE_STATUS = {
    UNSUBMITTED: 'unsubmitted',
    PENDING: 'pending',
    VERIFIED: 'verified',
    REJECTED: 'rejected'
} as const

const PATIENT_NOTE_MAX = 2048
const LIST_LIMIT = 200
const FIRST_REGISTRATION_YEAR = 1940

function refused<T>(field: string, errorCode: ErrorCode, httpStatus: number): Result<T> {
    return { data: undefined as never, hasErrors: true, errors: [{ field, errorCode, httpStatus }] }
}

export function licenseStatusToGql(status: string): ProfessionalLicenseStatus {
    const upper = status.toUpperCase()
    return (Object.values(ProfessionalLicenseStatus) as string[]).includes(upper)
        ? upper as ProfessionalLicenseStatus
        : ProfessionalLicenseStatus.Unsubmitted
}

/** Full-width digits typed on a Japanese keyboard become ASCII. Anything else that is not a digit is refused. */
export function normalizeRegistrationNumber(value: string): string | null {
    const ascii = value.trim().replace(/[０-９]/g, digit => String.fromCharCode(digit.charCodeAt(0) - 0xFEE0))
    return /^[0-9]{1,6}$/.test(ascii) ? ascii : null
}

export function isRegistrationYear(year: number, now: Date = new Date()): boolean {
    return Number.isInteger(year) && year >= FIRST_REGISTRATION_YEAR && year <= now.getUTCFullYear()
}

export async function getMyProfessionalProfile(access: ListingAccess): Promise<MyProfessionalProfile | null> {
    if (access.professionalId === null) {
        return null
    }
    const account = await db.selectFrom('professional_accounts')
        .select(['hps_id', 'license_status', 'license_decision_note'])
        .where('hps_id', '=', access.professionalId)
        .executeTakeFirst()
    if (account === undefined) {
        return null
    }
    const status = licenseStatusToGql(account.license_status)
    return {
        professionalId: account.hps_id,
        licenseStatus: status,
        licenseDecisionNote: status === ProfessionalLicenseStatus.Rejected ? account.license_decision_note : null,
        pendingChange: await pendingChangeFor({ professionalId: account.hps_id })
    }
}

async function profileOrMissing(access: ListingAccess): Promise<Result<MyProfessionalProfile>> {
    const profile = await getMyProfessionalProfile(access)
    return profile === null
        ? refused('professionalId', ErrorCode.NOT_FOUND, 404)
        : { data: profile, hasErrors: false }
}

/** The fields a doctor changes at once, through updateHealthcareProfessional and its audit log. */
export async function updateMyProfessionalProfile(
    input: UpdateMyProfessionalProfileInput,
    access: ListingAccess
): Promise<Result<MyProfessionalProfile>> {
    if (access.sub === null || access.professionalId === null) {
        return refused('professionalId', ErrorCode.FORBIDDEN, 403)
    }
    const note = (input.additionalInfoForPatients ?? '').trim()
    if (note.length > PATIENT_NOTE_MAX) {
        return refused('additionalInfoForPatients', ErrorCode.INVALID_INPUT, 400)
    }
    const result = await updateHealthcareProfessional(access.professionalId, {
        spokenLanguages: input.spokenLanguages,
        specialties: input.specialties,
        ...(input.gender === undefined || input.gender === null ? {} : { gender: input.gender }),
        additionalInfoForPatients: note
    }, access.sub)
    if (result.hasErrors) {
        return result as Result<never>
    }
    logger.info(`DB-UPDATE: professional ${access.professionalId} profile fields updated by the doctor`)
    return profileOrMissing(access)
}

export async function submitMyLicense(
    input: SubmitMyLicenseInput,
    access: ListingAccess
): Promise<Result<MyProfessionalProfile>> {
    if (access.professionalId === null) {
        return refused('professionalId', ErrorCode.FORBIDDEN, 403)
    }
    const number = normalizeRegistrationNumber(input.registrationNumber)
    if (number === null) {
        return refused('registrationNumber', ErrorCode.INVALID_INPUT, 400)
    }
    if (!isRegistrationYear(input.registrationYear)) {
        return refused('registrationYear', ErrorCode.INVALID_INPUT, 400)
    }
    const updated = await db.updateTable('professional_accounts')
        .set({
            license_number: number,
            license_year: input.registrationYear,
            license_status: LICENSE_STATUS.PENDING,
            license_submitted_at: sql`now()`,
            license_decided_at: null,
            license_decided_by: null,
            license_decision_note: null
        })
        .where('hps_id', '=', access.professionalId)
        .where('license_status', 'in', [LICENSE_STATUS.UNSUBMITTED, LICENSE_STATUS.REJECTED])
        .executeTakeFirst()
    if (Number(updated.numUpdatedRows) !== 1) {
        return refused('registrationNumber', ErrorCode.LICENSE_ALREADY_SUBMITTED, 409)
    }
    return profileOrMissing(access)
}

export async function requestMyProfileChange(
    input: RequestMyProfileChangeInput,
    access: ListingAccess
): Promise<Result<ListingChangeRequest>> {
    if (access.sub === null || access.professionalId === null) {
        return refused('professionalId', ErrorCode.FORBIDDEN, 403)
    }
    const validation = validateUpdateProfessionalInput({ names: input.names })
    if (validation.hasErrors) {
        return validation as Result<never>
    }
    const note = typeof input.note === 'string' ? input.note.trim() : ''
    if (note.length > DECISION_NOTE_MAX) {
        return refused('note', ErrorCode.INVALID_INPUT, 400)
    }
    return createChangeRequest({
        professionalId: access.professionalId,
        changes: note === '' ? { names: input.names } : { names: input.names, note },
        requestedBy: access.sub
    })
}

// Moderators

export async function listProfessionalLicenseChecks(): Promise<ProfessionalLicenseCheck[]> {
    const rows = await db.selectFrom('professional_accounts as account')
        .innerJoin('hps', 'hps.id', 'account.hps_id')
        .select([
            'account.id',
            'account.hps_id',
            'hps.names',
            'account.license_number',
            'account.license_year',
            'account.invited_by_facility_id',
            'account.license_submitted_at'
        ])
        .where('account.license_status', '=', LICENSE_STATUS.PENDING)
        .orderBy('account.license_submitted_at')
        .limit(LIST_LIMIT)
        .execute()
    return rows.flatMap(row => row.license_number === null || row.license_year === null
        ? []
        : [{
            accountId: row.id,
            professionalId: row.hps_id,
            names: row.names,
            registrationNumber: row.license_number,
            registrationYear: row.license_year,
            invitedByFacilityId: row.invited_by_facility_id,
            submittedAt: row.license_submitted_at ?? ''
        }])
}

export async function decideProfessionalLicense(
    input: DecideProfessionalLicenseInput,
    decidedBy: string
): Promise<Result<ProfessionalLicenseCheck>> {
    if (!UUID_REGEX.test(input.accountId)) {
        return refused('accountId', ErrorCode.NOT_FOUND, 404)
    }
    const note = boundedText(input.note, DECISION_NOTE_MAX)
    if (!input.verified && note === null) {
        return refused('note', ErrorCode.DECISION_NOTE_REQUIRED, 400)
    }
    const check = (await listProfessionalLicenseChecks()).find(row => row.accountId === input.accountId)
    const updated = await db.updateTable('professional_accounts')
        .set({
            license_status: input.verified ? LICENSE_STATUS.VERIFIED : LICENSE_STATUS.REJECTED,
            license_decided_by: decidedBy,
            license_decided_at: sql`now()`,
            license_decision_note: note
        })
        .where('id', '=', input.accountId)
        .where('license_status', '=', LICENSE_STATUS.PENDING)
        .executeTakeFirst()
    if (check === undefined || Number(updated.numUpdatedRows) !== 1) {
        return refused('accountId', ErrorCode.SUBMISSION_STATUS_CHANGED, 409)
    }
    logger.info(`DB-UPDATE: professional account ${input.accountId} license ${input.verified ? 'verified' : 'rejected'}`)
    return { data: check, hasErrors: false }
}
