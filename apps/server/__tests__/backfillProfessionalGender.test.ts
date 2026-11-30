import { fileURLToPath } from 'node:url'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as gqlType from '@findadoc/graphql'
import type { gqlMutation } from '../utils/gqlTool.js'
import {
    backfillProfessionalGender,
    CHUNK_SIZE,
    failureReason,
    GenderBackfillError,
    main,
    parseGenderList,
    scriptKysely
} from '../utils/backfillProfessionalGender.js'
import { generateRandomCreateHealthcareProfessionalInput } from '../src/fakeData/fakeHealthcareProfessionals.js'
import { gqlApiUrl, sharedFacilityIds } from './testSetup.test.js'
import { createHealthcareProfessionalMutation } from './healthcareProfessional.test.js'

const CA_BUNDLE = fileURLToPath(new URL('../certs/rds-ap-northeast-1-bundle.pem', import.meta.url))
const ID_A = '00000000-0000-4000-8000-000000000001'
const ID_B = '00000000-0000-4000-8000-000000000002'

/** The error a call throws, so a test can check what the CLI would print for it. */
function caught(run: () => unknown): unknown {
    try {
        run()
    } catch (error) {
        return error
    }
    throw new Error('expected the call to throw')
}

async function createProfessional(gender?: gqlType.Gender): Promise<string> {
    const created = await request(gqlApiUrl).post('').send({
        query: createHealthcareProfessionalMutation,
        variables: {
            input: {
                ...generateRandomCreateHealthcareProfessionalInput(),
                facilityIds: [sharedFacilityIds[0] ?? ''],
                gender
            }
        }
    } as gqlMutation<gqlType.CreateHealthcareProfessionalInput>)

    expect(created.body.errors).toBeUndefined()
    return created.body.data.createHealthcareProfessional.id as string
}

describe('parseGenderList', () => {
    it('reads one gender per professional', () => {
        expect(parseGenderList(`hps_id,gender\n${ID_A},FEMALE\r\n${ID_B},MALE\n`)).toEqual([
            { id: ID_A, gender: gqlType.Gender.Female },
            { id: ID_B, gender: gqlType.Gender.Male }
        ])
    })

    it('lowercases ids, so an uppercase id matches the stored row and counts as a duplicate', () => {
        const upper = 'ABCDEF01-0000-4000-8000-00000000000A'
        expect(parseGenderList(`hps_id,gender
${upper},FEMALE`)).toEqual([
            { id: upper.toLowerCase(), gender: gqlType.Gender.Female }
        ])
        expect(() => parseGenderList(`hps_id,gender
${upper},FEMALE
${upper.toLowerCase()},MALE`)).toThrow(/Line 3/)
    })

    it('refuses a list without the header', () => {
        expect(() => parseGenderList(`${ID_A},FEMALE`)).toThrow(/header/)
    })

    it('refuses UNKNOWN, an unknown value, a bad id, and a duplicate, naming only the line', () => {
        expect(() => parseGenderList(`hps_id,gender\n${ID_A},UNKNOWN`)).toThrow(/Line 2/)
        expect(() => parseGenderList(`hps_id,gender\n${ID_A},female`)).toThrow(/Line 2/)
        expect(() => parseGenderList('hps_id,gender\nnot-an-id,FEMALE')).toThrow(/Line 2/)
        expect(() => parseGenderList(`hps_id,gender\n${ID_A},FEMALE\n${ID_A},MALE`)).toThrow(/Line 3/)
    })
})

describe('backfillProfessionalGender', () => {
    afterEach(() => {
        vi.unstubAllEnvs()
    })

    it('reports in a dry-run, then sets only professionals that are still UNKNOWN', async () => {
        const unknownId = await createProfessional()
        const setId = await createProfessional(gqlType.Gender.Male)
        const missingId = '00000000-0000-4000-8000-0000000000ff'
        const list = [
            { id: unknownId, gender: gqlType.Gender.Female },
            { id: setId, gender: gqlType.Gender.Female },
            { id: missingId, gender: gqlType.Gender.Female }
        ]

        const db = scriptKysely()
        try {
            const dryRun = await backfillProfessionalGender(db, list, false)
            expect(dryRun).toMatchObject({ listed: 3, toSet: 1, alreadySet: 1, notFound: 1, updated: 0 })

            const written = await backfillProfessionalGender(db, list, true)
            expect(written.updated).toBe(1)

            const rows = await db.selectFrom('hps').select(['id', 'gender']).where('id', 'in', [unknownId, setId])
                .execute()
            const byId = new Map(rows.map(row => [row.id, row.gender]))
            expect(byId.get(unknownId)).toBe(gqlType.Gender.Female)
            // A moderator's answer is never overwritten.
            expect(byId.get(setId)).toBe(gqlType.Gender.Male)
            expect((await backfillProfessionalGender(db, list, false)).toSet).toBe(0)
        } finally {
            await db.destroy()
        }
    })

    it('reads a list longer than one chunk without dropping an assignment', async () => {
        const id = await createProfessional()
        const filler = Array.from({ length: CHUNK_SIZE }, (_, index) => ({
            id: `00000000-0000-4000-9000-${String(index).padStart(12, '0')}`,
            gender: gqlType.Gender.Female
        }))
        const db = scriptKysely()
        try {
            const report = await backfillProfessionalGender(db, [...filler, { id, gender: gqlType.Gender.Male }], false)
            expect(report).toMatchObject({ listed: CHUNK_SIZE + 1, toSet: 1, notFound: CHUNK_SIZE })
        } finally {
            await db.destroy()
        }
    })

    it('prints only the code when the CA file cannot be read, never its path', () => {
        vi.stubEnv('FINDADOC_DB_TARGET', 'production')
        vi.stubEnv('PGHOST', 'findadoc.example.ap-northeast-1.rds.amazonaws.com')
        vi.stubEnv('PGHOSTADDR', '127.0.0.1')
        vi.stubEnv('PGPORT', '15432')
        vi.stubEnv('PGUSER', 'findadoc_readonly')
        vi.stubEnv('PGPASSWORD', 'fake-iam-token')
        vi.stubEnv('PGSSLROOTCERT', 'C:/missing/secret-path/ca.pem')

        expect(failureReason(caught(() => scriptKysely()))).toBe('error ENOENT')
    })

    it('says to check PGHOST without printing the remote host', () => {
        vi.stubEnv('FINDADOC_DB_TARGET', '')
        vi.stubEnv('PGHOST', 'private-db.internal.example')

        const reason = failureReason(caught(() => scriptKysely()))
        expect(reason).toMatch(/Check PGHOST/)
        expect(reason).not.toContain('private-db')
    })

    it('says to check PGPORT without printing its value', () => {
        vi.stubEnv('FINDADOC_DB_TARGET', '')
        vi.stubEnv('PGHOST', '127.0.0.1')
        vi.stubEnv('PGPORT', 'not-a-port-secret')

        const reason = failureReason(caught(() => scriptKysely()))
        expect(reason).toMatch(/Check PGPORT/)
        expect(reason).not.toContain('secret')
    })

    it('refuses a production write without --confirm-production', async () => {
        vi.stubEnv('FINDADOC_DB_TARGET', 'production')
        vi.stubEnv('PGHOST', 'findadoc.example.ap-northeast-1.rds.amazonaws.com')
        vi.stubEnv('PGHOSTADDR', '127.0.0.1')
        vi.stubEnv('PGPORT', '15432')
        vi.stubEnv('PGUSER', 'findadoc_operator')
        vi.stubEnv('PGPASSWORD', 'fake-iam-token')
        vi.stubEnv('PGSSLROOTCERT', CA_BUNDLE)

        const run = main(['node', 'backfillProfessionalGender.ts', '--write', '--from', 'list.csv'])
        await expect(run).rejects.toThrow(/confirm-production/)
        // The CLI shows the guard's instruction instead of hiding it as an unexpected error.
        expect(failureReason(await run.catch((error: unknown) => error))).toMatch(/--confirm-production/)
    })
})

describe('failureReason', () => {
    it('prints the message the script raised itself', () => {
        expect(failureReason(new GenderBackfillError('Pass the reviewed list with --from <file.csv>.')))
            .toBe('Pass the reviewed list with --from <file.csv>.')
    })

    it('prints only the code of a file or database error, never its message', () => {
        const missing = Object.assign(new Error('ENOENT: no such file, open C:/private/list.csv'), { code: 'ENOENT' })
        expect(failureReason(missing)).toBe('error ENOENT')
        expect(failureReason(new Error('duplicate key value (id)=(secret)'))).toBe('unexpected error')
    })
})
