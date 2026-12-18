import { db } from '../kyselyClient.js'

/**
 * Adds a facility's booking plan, and the verification an admin's clinic set-up implies. Booking
 * roles and the public booking form need the plan (docs/listing-claims.md).
 */
export async function ensureBookingPlan(facilityId: string, adminSub: string | null): Promise<void> {
    await db.transaction().execute(async transaction => {
        await transaction.insertInto('booking_plans')
            .values({ facility_id: facilityId, source: 'admin', created_by: adminSub })
            .onConflict(conflict => conflict.column('facility_id').doNothing())
            .execute()
        await transaction.insertInto('facility_verifications')
            .values({ facility_id: facilityId, source: 'admin', verified_by: adminSub })
            .onConflict(conflict => conflict.column('facility_id').doNothing())
            .execute()
    })
}
