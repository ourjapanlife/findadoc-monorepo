import { afterAll, describe, expect, it } from 'vitest'
import { sql } from 'kysely'
import { db } from '../src/kyselyClient.js'
import { ErrorCode } from '../src/result.js'
import { generateRandomCreateSubmissionInput } from '../src/fakeData/fakeSubmissions.js'
import { createSubmission, updateSubmission } from '../src/services/submissionService.js'
import { SUBMISSION_STATUS } from '../src/typeDefs/kyselyTypes.js'

const MODERATOR = 'test|moderator'
const submissionIds: string[] = []

/** Waits until the save's update is blocked on the row lock, so the race happens in a known order. */
async function waitForLockWaiter(): Promise<void> {
    for (let attempt = 0; attempt < 100; attempt += 1) {
        const waiting = await sql<{ count: string }>`
            select count(*)::text as count from pg_stat_activity
            where wait_event_type = 'Lock' and query like 'update "submissions"%'
        `.execute(db)
        if (Number(waiting.rows[0]?.count ?? '0') > 0) {
            return
        }
        await new Promise(resolve => setTimeout(resolve, 50))
    }
    throw new Error('no statement waited on the row lock')
}

/**
 * Runs a moderator's draft save while another transaction holds the submission's row, then lets
 * that transaction set `status` and commit. The save read the old status, so its compare-and-set
 * matches no row.
 */
async function saveWhileStatusChanges(id: string, status: typeof SUBMISSION_STATUS[keyof typeof SUBMISSION_STATUS]) {
    let save: ReturnType<typeof updateSubmission> | undefined
    await db.transaction().execute(async transaction => {
        await transaction.selectFrom('submissions').select('id').where('id', '=', id).forUpdate().execute()
        save = updateSubmission(id, { notes: 'Checked the clinic website.' }, MODERATOR)
        await waitForLockWaiter()
        await transaction.updateTable('submissions').set({ status }).where('id', '=', id).execute()
    })
    if (save === undefined) {
        throw new Error('the save did not start')
    }
    return save
}

async function newListing(): Promise<string> {
    const created = await createSubmission(generateRandomCreateSubmissionInput(), MODERATOR)
    expect(created.hasErrors).toBe(false)
    submissionIds.push(created.data.id)
    return created.data.id
}

function errorCodes(result: Awaited<ReturnType<typeof updateSubmission>>) {
    return result.errors?.map(error => error.errorCode)
}

describe('updateSubmission when another moderator decides first', () => {
    afterAll(async () => {
        if (submissionIds.length > 0) {
            await db.deleteFrom('submissions').where('id', 'in', submissionIds).execute()
        }
    })

    it('answers SUBMISSION_ALREADY_APPROVED when an approval lands during the save', async () => {
        const id = await newListing()

        const result = await saveWhileStatusChanges(id, SUBMISSION_STATUS.APPROVED)

        expect(result.hasErrors).toBe(true)
        expect(errorCodes(result)).toEqual([ErrorCode.SUBMISSION_ALREADY_APPROVED])
    })

    it('still answers SUBMISSION_STATUS_CHANGED when a decline lands during the save', async () => {
        const id = await newListing()

        const result = await saveWhileStatusChanges(id, SUBMISSION_STATUS.REJECTED)

        expect(result.hasErrors).toBe(true)
        expect(errorCodes(result)).toEqual([ErrorCode.SUBMISSION_STATUS_CHANGED])
    })
})
