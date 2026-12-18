import { sql } from 'kysely'
import { isAuthenticatedUser, type User, type UserContext } from '../auth.js'
import {
    MEMBERSHIP_ROLE,
    claimPendingInvites,
    isMembershipRole,
    keepHighestRole,
    verifiedEmailFromUser,
    type MembershipRole
} from '../booking/access.js'
import { db } from '../kyselyClient.js'
import { errorLogFields, logger } from '../logger.js'

/**
 * Who may manage a directory listing or a doctor profile in the clinics app
 * (docs/listing-claims.md). It is apart from BookingAccess: a listing membership never opens a
 * booking, and a booking membership opens the listing only once the facility is verified.
 */
export type ListingAccess = {
    /** Auth0 sub of the signed-in user, or null when signed out. */
    sub: string | null
    /** Lower-cased verified email, or null. */
    email: string | null
    /** Facility id -> owner or staff, claimed rows at a verified facility only. */
    memberships: Map<string, MembershipRole>
    /** The professional (hps id) whose claimed account this is, or null. */
    professionalId: string | null
}

const accessByContext = new WeakMap<UserContext, Promise<ListingAccess>>()

/** One read per request, shared by every listing resolver in it. */
export function listingAccessForContext(context: UserContext): Promise<ListingAccess> {
    const cached = accessByContext.get(context)
    if (cached !== undefined) {
        return cached
    }
    const access = listingAccessFor(context.user)
    accessByContext.set(context, access)
    return access
}

/** Attach a pending doctor invite for this verified email to the signed-in user. */
async function claimProfessionalInvite(user: User): Promise<void> {
    const email = verifiedEmailFromUser(user)
    if (email === undefined) {
        return
    }
    try {
        await db.updateTable('professional_accounts')
            .set({ auth0_sub: user.sub, claimed_at: sql`now()` })
            .where('invited_email', '=', email)
            .where('auth0_sub', 'is', null)
            .where(({ not, exists, selectFrom }) => not(exists(
                selectFrom('professional_accounts as other')
                    .select('other.id')
                    .where('other.auth0_sub', '=', user.sub)
            )))
            .execute()
    } catch (error) {
        logger.error(`Doctor invite claim failed for ${user.sub}`, errorLogFields(error))
    }
}

export async function listingAccessFor(user: User | null | undefined): Promise<ListingAccess> {
    const access: ListingAccess = { sub: null, email: null, memberships: new Map(), professionalId: null }
    if (user === null || user === undefined || !isAuthenticatedUser(user)) {
        return access
    }
    access.sub = user.sub
    access.email = verifiedEmailFromUser(user) ?? null

    await claimPendingInvites(user)
    await claimProfessionalInvite(user)

    const [memberships, account] = await Promise.all([
        db.selectFrom('clinic_memberships as membership')
            .innerJoin('facility_verifications as verification', 'verification.facility_id', 'membership.facility_id')
            .select(['membership.facility_id', 'membership.role'])
            .where('membership.auth0_sub', '=', user.sub)
            .execute(),
        db.selectFrom('professional_accounts')
            .select('hps_id')
            .where('auth0_sub', '=', user.sub)
            .executeTakeFirst()
    ])

    for (const row of memberships) {
        if (row.facility_id !== null && isMembershipRole(row.role)) {
            keepHighestRole(access.memberships, row.facility_id, row.role)
        }
    }
    access.professionalId = account?.hps_id ?? null
    return access
}

/** Listing owner: the claimed owner of a verified facility. Only they edit it and invite its doctors. */
export function isListingOwner(access: ListingAccess, facilityId: string | null | undefined): boolean {
    return typeof facilityId === 'string' && access.memberships.get(facilityId) === MEMBERSHIP_ROLE.OWNER
}

/** Listing member: a claimed owner or staff row at a verified facility. They see the listing. */
export function isListingMember(access: ListingAccess, facilityId: string | null | undefined): boolean {
    return typeof facilityId === 'string' && access.memberships.has(facilityId)
}

/** The doctor themself: the claimed account for this professional. */
export function isProfessionalSelf(access: ListingAccess, professionalId: string | null | undefined): boolean {
    return typeof professionalId === 'string' && access.professionalId === professionalId
}
