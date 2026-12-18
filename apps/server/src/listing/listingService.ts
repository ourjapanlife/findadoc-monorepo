import {
    ClinicMemberRole,
    ProfessionalLicenseStatus,
    type InviteProfessionalInput,
    type ListingChangeRequest,
    type ManagedListing,
    type ManagedProfessional,
    type RequestListingChangeInput,
    type UpdateManagedListingInput
} from '@findadoc/graphql'
import { MEMBERSHIP_ROLE } from '../booking/access.js'
import { db } from '../kyselyClient.js'
import { logger } from '../logger.js'
import { ErrorCode, type Result } from '../result.js'
import { storedContactInput, updateFacility } from '../services/facilityService.js'
import { UUID_REGEX, validateUpdateFacilityInput } from '../validation/validateFacility.js'
import { isListingMember, isListingOwner, type ListingAccess } from './access.js'
import { createChangeRequest, pendingChangeFor, type FacilityChanges } from './changeRequests.js'
import { DECISION_NOTE_MAX } from './claimRules.js'
import { ensureBookingPlan } from './bookingPlans.js'
import { licenseStatusToGql } from './professionalService.js'

/**
 * A verified clinic's listing in the clinics app (docs/listing-claims.md). The owner changes the
 * everyday fields at once and asks a moderator for names, address, and pin. Staff only see it.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_EMAIL_LENGTH = 254
const PROFESSIONALS_LIMIT = 200

function refused<T>(field: string, errorCode: ErrorCode, httpStatus: number): Result<T> {
    return { data: undefined as never, hasErrors: true, errors: [{ field, errorCode, httpStatus }] }
}

async function professionalsFor(facilityId: string): Promise<ManagedProfessional[]> {
    const rows = await db.selectFrom('hps_facilities as link')
        .innerJoin('hps', 'hps.id', 'link.hps_id')
        .leftJoin('professional_accounts as account', 'account.hps_id', 'hps.id')
        .select([
            'hps.id',
            'hps.names',
            'account.invited_email',
            'account.auth0_sub',
            'account.invited_by_facility_id',
            'account.license_status'
        ])
        .where('link.facilities_id', '=', facilityId)
        .where('hps.archived_at', 'is', null)
        .orderBy('hps.created_date')
        .limit(PROFESSIONALS_LIMIT)
        .execute()
    return rows.map(row => {
        const ours = row.invited_by_facility_id === null || row.invited_by_facility_id === facilityId
        return {
            professionalId: row.id,
            names: row.names,
            invitedEmail: ours ? row.invited_email : null,
            claimed: row.auth0_sub !== null,
            invitedByAnotherClinic: !ours,
            licenseStatus: row.license_status === null
                ? ProfessionalLicenseStatus.Unsubmitted
                : licenseStatusToGql(row.license_status)
        }
    })
}

async function managedListingFor(facilityId: string, access: ListingAccess): Promise<ManagedListing | null> {
    const role = access.memberships.get(facilityId)
    if (role === undefined) {
        return null
    }
    const facility = await db.selectFrom('facilities')
        .leftJoin('booking_plans as plan', 'plan.facility_id', 'facilities.id')
        .select(['facilities.id', 'facilities.name_en', 'facilities.name_ja', 'plan.facility_id as plan_facility_id'])
        .where('facilities.id', '=', facilityId)
        .executeTakeFirst()
    if (facility === undefined) {
        return null
    }
    const owner = role === MEMBERSHIP_ROLE.OWNER
    return {
        facilityId,
        nameEn: facility.name_en,
        nameJa: facility.name_ja,
        role: owner ? ClinicMemberRole.Owner : ClinicMemberRole.Staff,
        hasBookingPlan: facility.plan_facility_id !== null,
        pendingChange: await pendingChangeFor({ facilityId }),
        professionals: owner ? await professionalsFor(facilityId) : []
    }
}

export async function listMyListings(access: ListingAccess): Promise<ManagedListing[]> {
    const listings = await Promise.all([...access.memberships.keys()].map(id => managedListingFor(id, access)))
    return listings
        .filter((listing): listing is ManagedListing => listing !== null)
        .sort((a, b) => a.nameEn.localeCompare(b.nameEn))
}

export async function getManagedListing(facilityId: string, access: ListingAccess): Promise<ManagedListing | null> {
    if (!UUID_REGEX.test(facilityId) || !isListingMember(access, facilityId)) {
        return null
    }
    return managedListingFor(facilityId, access)
}

/** The everyday fields, live, through updateFacility. The owner's sub goes in the audit log. */
export async function updateManagedListing(
    input: UpdateManagedListingInput,
    access: ListingAccess
): Promise<Result<ManagedListing>> {
    if (access.sub === null || !isListingOwner(access, input.facilityId)) {
        return refused('facilityId', ErrorCode.FORBIDDEN, 403)
    }
    const result = await updateFacility(input.facilityId, {
        contact: {
            phone: input.phone,
            website: input.website ?? '',
            email: input.email ?? ''
        },
        supportedLanguages: input.supportedLanguages,
        careServices: input.careServices,
        paymentOptions: input.paymentOptions,
        openingHours: input.openingHours,
        additionalInfoEn: input.additionalInfoEn ?? null,
        additionalInfoJa: input.additionalInfoJa ?? null
    }, access.sub)
    if (result.hasErrors) {
        return result as Result<never>
    }
    logger.info(`DB-UPDATE: facility ${input.facilityId} listing fields updated by its owner`)
    const listing = await managedListingFor(input.facilityId, access)
    return listing === null ? refused('facilityId', ErrorCode.NOT_FOUND, 404) : { data: listing, hasErrors: false }
}

function facilityChangesFrom(input: RequestListingChangeInput): FacilityChanges {
    const changes: FacilityChanges = {}
    if (typeof input.nameEn === 'string' && input.nameEn.trim() !== '') {
        changes.nameEn = input.nameEn.trim()
    }
    if (typeof input.nameJa === 'string' && input.nameJa.trim() !== '') {
        changes.nameJa = input.nameJa.trim()
    }
    if (input.address !== undefined && input.address !== null) {
        changes.address = input.address
    }
    if (typeof input.googleMapsUrl === 'string' && input.googleMapsUrl.trim() !== '') {
        changes.googleMapsUrl = input.googleMapsUrl.trim()
    }
    return changes
}

/** Names, address, and pin go to a moderator. They are checked with the moderation rules first. */
export async function requestListingChange(
    input: RequestListingChangeInput,
    access: ListingAccess
): Promise<Result<ListingChangeRequest>> {
    if (access.sub === null || !isListingOwner(access, input.facilityId)) {
        return refused('facilityId', ErrorCode.FORBIDDEN, 403)
    }
    const changes = facilityChangesFrom(input)
    if (Object.keys(changes).length === 0) {
        return refused('changes', ErrorCode.CHANGE_REQUEST_EMPTY, 400)
    }
    if (changes.googleMapsUrl !== undefined && changes.address === undefined) {
        return refused('address', ErrorCode.REQUIRED, 400)
    }
    const note = typeof input.note === 'string' ? input.note.trim() : ''
    if (note.length > DECISION_NOTE_MAX) {
        return refused('note', ErrorCode.INVALID_INPUT, 400)
    }
    const facility = await db.selectFrom('facilities').select('contact').where('id', '=', input.facilityId)
        .executeTakeFirst()
    const phone = storedContactInput(facility?.contact)?.phone ?? ''
    const validation = validateUpdateFacilityInput({
        nameEn: changes.nameEn,
        nameJa: changes.nameJa,
        ...(changes.address === undefined ? {} : { contact: { phone, address: changes.address } })
    }, { legacyPhoneCheckedUnderLock: true, legacyWebsiteCheckedUnderLock: true })
    if (validation.hasErrors) {
        return validation as Result<never>
    }
    return createChangeRequest({
        facilityId: input.facilityId,
        changes: note === '' ? changes : { ...changes, note },
        requestedBy: access.sub
    })
}

/**
 * The verified clinic's owner vouches that a linked doctor works there, by inviting their email.
 * One clinic's invite counts per doctor. It can be re-sent to another email until it is claimed.
 */
export async function inviteProfessional(
    input: InviteProfessionalInput,
    access: ListingAccess
): Promise<Result<ManagedProfessional>> {
    if (access.sub === null || !isListingOwner(access, input.facilityId)) {
        return refused('facilityId', ErrorCode.FORBIDDEN, 403)
    }
    const email = input.email.trim().toLowerCase()
    if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
        return refused('email', ErrorCode.INVALID_INPUT, 400)
    }
    if (!UUID_REGEX.test(input.professionalId)) {
        return refused('professionalId', ErrorCode.INVALID_INPUT, 400)
    }
    const link = await db.selectFrom('hps_facilities')
        .innerJoin('hps', 'hps.id', 'hps_facilities.hps_id')
        .select('hps.id')
        .where('hps_facilities.hps_id', '=', input.professionalId)
        .where('hps_facilities.facilities_id', '=', input.facilityId)
        .where('hps.archived_at', 'is', null)
        .executeTakeFirst()
    if (link === undefined) {
        return refused('professionalId', ErrorCode.PROFESSIONAL_NOT_AT_FACILITY, 400)
    }

    const existing = await db.selectFrom('professional_accounts')
        .select(['id', 'auth0_sub', 'invited_by_facility_id'])
        .where('hps_id', '=', input.professionalId)
        .executeTakeFirst()
    const takenElsewhere = existing !== undefined
        && (existing.auth0_sub !== null || existing.invited_by_facility_id !== input.facilityId)
    if (takenElsewhere) {
        return refused('professionalId', ErrorCode.PROFESSIONAL_ALREADY_INVITED, 409)
    }
    if (existing === undefined) {
        await db.insertInto('professional_accounts')
            .values({
                hps_id: input.professionalId,
                invited_email: email,
                invited_by: access.sub,
                invited_by_facility_id: input.facilityId
            })
            .onConflict(conflict => conflict.column('hps_id').doNothing())
            .execute()
    } else {
        await db.updateTable('professional_accounts')
            .set({ invited_email: email, invited_by: access.sub })
            .where('id', '=', existing.id)
            .where('auth0_sub', 'is', null)
            .execute()
    }
    logger.info(`DB-UPSERT: doctor invite for professional ${input.professionalId} from facility ${input.facilityId}`)
    const professional = (await professionalsFor(input.facilityId))
        .find(row => row.professionalId === input.professionalId)
    return professional === undefined
        ? refused('professionalId', ErrorCode.NOT_FOUND, 404)
        : { data: professional, hasErrors: false }
}

/**
 * Lets a clinic take bookings, or stops it. Admins only. Turning it on also marks the facility
 * verified, since an admin set the clinic up.
 */
export async function setBookingPlan(facilityId: string, enabled: boolean, adminSub: string): Promise<Result<boolean>> {
    if (!UUID_REGEX.test(facilityId)) {
        return refused('facilityId', ErrorCode.INVALID_INPUT, 400)
    }
    const facility = await db.selectFrom('facilities').select('id').where('id', '=', facilityId).executeTakeFirst()
    if (facility === undefined) {
        return refused('facilityId', ErrorCode.NOT_FOUND, 404)
    }
    if (!enabled) {
        await db.deleteFrom('booking_plans').where('facility_id', '=', facilityId).execute()
        return { data: false, hasErrors: false }
    }
    await ensureBookingPlan(facilityId, adminSub)
    return { data: true, hasErrors: false }
}
