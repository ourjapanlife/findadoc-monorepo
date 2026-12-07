import { randomUUID } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { db } from '../src/kyselyClient.js'
import { ErrorCode } from '../src/result.js'
import { createSubmission } from '../src/services/submissionService.js'
import { generateRandomCreateSubmissionInput } from '../src/fakeData/fakeSubmissions.js'

const VISITOR = 'anonymous'

async function submissionsNamed(name: string): Promise<number> {
    const rows = await db.selectFrom('submissions')
        .select('id')
        .where('healthcare_professional_name', '=', name)
        .execute()
    return rows.length
}

describe('createSubmission signed-out budget', () => {
    it('does not spend the budget on input that fails validation', async () => {
        const allowWrite = vi.fn(() => true)
        const invalid = { ...generateRandomCreateSubmissionInput(), googleMapsUrl: 'not a maps link' }

        const result = await createSubmission(invalid, VISITOR, { allowWrite })

        expect(result.hasErrors).toBe(true)
        expect(result.errors?.some(error => error.errorCode === ErrorCode.TOO_MANY_REQUESTS)).toBe(false)
        expect(allowWrite).not.toHaveBeenCalled()
    })

    it('spends the budget once for valid input and saves the submission', async () => {
        const allowWrite = vi.fn(() => true)

        const result = await createSubmission(generateRandomCreateSubmissionInput(), VISITOR, { allowWrite })

        expect(result.hasErrors).toBe(false)
        expect(allowWrite).toHaveBeenCalledTimes(1)
    })

    it('refuses valid input with TOO_MANY_REQUESTS and writes nothing once the budget is spent', async () => {
        const name = `Budget ${randomUUID().replace(/[^a-f]/g, '')}`
        const input = { ...generateRandomCreateSubmissionInput(), healthcareProfessionalName: name }

        const result = await createSubmission(input, VISITOR, { allowWrite: () => false })

        expect(result).toMatchObject({
            hasErrors: true,
            errors: [{ field: 'clientIp', errorCode: ErrorCode.TOO_MANY_REQUESTS, httpStatus: 429 }]
        })
        expect(await submissionsNamed(name)).toBe(0)
    })
})
