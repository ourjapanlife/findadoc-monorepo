import { sql } from 'kysely'
import { db } from '../kyselyClient.js'
import { deleteBookingObject } from '../storage/objectStorage.js'
import { CLAIM_STATUS, OPEN_CLAIM_STATUSES } from './claimRules.js'
import { LICENSE_STATUS } from './professionalService.js'

/**
 * Retention for listing claims and doctor licenses (docs/listing-claims.md):
 *
 * - a claim document is deleted 90 days after the claim is decided or withdrawn;
 * - a draft nobody touched for 90 days is deleted, with its document;
 * - a decided or withdrawn claim row is deleted 2 years after;
 * - a decided or withdrawn change request is deleted 2 years after (a withdrawn one has no decision
 *   time, so its creation counts);
 * - a doctor's registration number and year are cleared 30 days after the license is decided.
 *
 * Nothing here logs. The caller logs the counts.
 */

export const CLAIM_DOCUMENT_RETENTION_DAYS = 90
export const STALE_DRAFT_DAYS = 90
export const CLAIM_ROW_RETENTION_DAYS = 2 * 365
export const LICENSE_NUMBER_RETENTION_DAYS = 30
export const CHANGE_REQUEST_RETENTION_DAYS = 2 * 365

const BATCH = 500

export type ListingPurgeResult = {
    documentsDeleted: number
    documentsFailed: number
    draftsDeleted: number
    claimsDeleted: number
    changeRequestsDeleted: number
    licensesCleared: number
}

function daysAgo(days: number, now: Date): string {
    return new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString()
}

const closedAt = sql<string>`coalesce(decided_at, updated_date)`

/** Deletes each object, then clears its key. A failed delete keeps the key for the next run. */
async function deleteDocuments(rows: Array<{ id: string, document_object_key: string | null }>):
Promise<{ deleted: number, failed: number }> {
    let deleted = 0
    let failed = 0
    for (const row of rows) {
        if (row.document_object_key === null) {
            continue
        }
        try {
            await deleteBookingObject(row.document_object_key)
            await db.updateTable('listing_claims').set({ document_object_key: null }).where('id', '=', row.id).execute()
            deleted += 1
        } catch {
            failed += 1
        }
    }
    return { deleted, failed }
}

export async function purgeListingData(options: { write: boolean, now?: Date }): Promise<ListingPurgeResult> {
    const now = options.now ?? new Date()
    const documentCutoff = daysAgo(CLAIM_DOCUMENT_RETENTION_DAYS, now)

    const closedDocuments = await db.selectFrom('listing_claims')
        .select(['id', 'document_object_key'])
        .where('status', 'not in', OPEN_CLAIM_STATUSES)
        .where('document_object_key', 'is not', null)
        .where(closedAt, '<=', documentCutoff)
        .limit(BATCH)
        .execute()
    const staleDrafts = await db.selectFrom('listing_claims')
        .select(['id', 'document_object_key'])
        .where('status', '=', CLAIM_STATUS.DRAFT)
        .where('updated_date', '<=', daysAgo(STALE_DRAFT_DAYS, now))
        .limit(BATCH)
        .execute()
    const oldClaims = await db.selectFrom('listing_claims')
        .select('id')
        .where('status', 'not in', OPEN_CLAIM_STATUSES)
        .where('document_object_key', 'is', null)
        .where(closedAt, '<=', daysAgo(CLAIM_ROW_RETENTION_DAYS, now))
        .limit(BATCH)
        .execute()
    const licenses = await db.selectFrom('professional_accounts')
        .select('id')
        .where('license_status', 'in', [LICENSE_STATUS.VERIFIED, LICENSE_STATUS.REJECTED])
        .where('license_number', 'is not', null)
        .where('license_decided_at', '<=', daysAgo(LICENSE_NUMBER_RETENTION_DAYS, now))
        .limit(BATCH)
        .execute()

    const oldChanges = await db.selectFrom('listing_change_requests')
        .select('id')
        .where('status', '!=', 'pending')
        .where(sql<string>`coalesce(decided_at, created_date)`, '<=', daysAgo(CHANGE_REQUEST_RETENTION_DAYS, now))
        .limit(BATCH)
        .execute()

    if (!options.write) {
        return {
            documentsDeleted: closedDocuments.length,
            documentsFailed: 0,
            draftsDeleted: staleDrafts.length,
            claimsDeleted: oldClaims.length,
            changeRequestsDeleted: oldChanges.length,
            licensesCleared: licenses.length
        }
    }

    const documents = await deleteDocuments([...closedDocuments, ...staleDrafts])
    // A draft whose document could not be deleted stays for the next run, so its key is not lost.
    const draftIds = staleDrafts.map(row => row.id)
    const drafts = draftIds.length === 0 ? 0 : Number((await db.deleteFrom('listing_claims')
        .where('id', 'in', draftIds)
        .where('document_object_key', 'is', null)
        .executeTakeFirst()).numDeletedRows)
    const claims = oldClaims.length === 0 ? 0 : Number((await db.deleteFrom('listing_claims')
        .where('id', 'in', oldClaims.map(row => row.id))
        .executeTakeFirst()).numDeletedRows)
    const changes = oldChanges.length === 0 ? 0 : Number((await db.deleteFrom('listing_change_requests')
        .where('id', 'in', oldChanges.map(row => row.id))
        .executeTakeFirst()).numDeletedRows)
    const cleared = licenses.length === 0 ? 0 : Number((await db.updateTable('professional_accounts')
        .set({ license_number: null, license_year: null })
        .where('id', 'in', licenses.map(row => row.id))
        .executeTakeFirst()).numUpdatedRows)

    return {
        documentsDeleted: documents.deleted,
        documentsFailed: documents.failed,
        draftsDeleted: drafts,
        claimsDeleted: claims,
        changeRequestsDeleted: changes,
        licensesCleared: cleared
    }
}
