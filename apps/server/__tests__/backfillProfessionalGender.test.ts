import { fileURLToPath } from 'node:url'
import pg from 'pg'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as gqlType from '@findadoc/graphql'
import type { gqlMutation } from '../utils/gqlTool.js'
import { backfillProfessionalGender, main, parseGenderList } from '../utils/backfillProfessionalGender.js'
import { scriptDatabaseConfig } from '../utils/scriptDatabase.js'
import { generateRandomCreateHealthcareProfessionalInput } from '../src/fakeData/fakeHealthcareProfessionals.js'
import { gqlApiUrl, sharedFacilityIds } from './testSetup.test.js'
import { createHealthcareProfessionalMutation } from './healthcareProfessional.test.js'

const CA_BUNDLE = fileURLToPath(new URL('../certs/rds-ap-northeast-1-bundle.pem', import.meta.url))
const ID_A = '00000000-0000-4000-8000-000000000001'
const ID_B = '00000000-0000-4000-8000-000000000002'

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

        const client = new pg.Client(scriptDatabaseConfig())
        await client.connect()
        try {
            const dryRun = await backfillProfessionalGender(client, list, false)
            expect(dryRun).toMatchObject({ listed: 3, toSet: 1, alreadySet: 1, notFound: 1, updated: 0 })

            const written = await backfillProfessionalGender(client, list, true)
            expect(written.updated).toBe(1)

            const rows = await client.query<{ id: string, gender: string }>(
                'select id, gender from hps where id = any($1::uuid[])', [[unknownId, setId]]
            )
            const byId = new Map(rows.rows.map(row => [row.id, row.gender]))
            expect(byId.get(unknownId)).toBe(gqlType.Gender.Female)
            // A moderator's answer is never overwritten.
            expect(byId.get(setId)).toBe(gqlType.Gender.Male)
            expect((await backfillProfessionalGender(client, list, false)).toSet).toBe(0)
        } finally {
            await client.end()
        }
    })

    it('refuses a production write without --confirm-production', async () => {
        vi.stubEnv('FINDADOC_DB_TARGET', 'production')
        vi.stubEnv('PGHOST', 'findadoc.example.ap-northeast-1.rds.amazonaws.com')
        vi.stubEnv('PGHOSTADDR', '127.0.0.1')
        vi.stubEnv('PGPORT', '15432')
        vi.stubEnv('PGUSER', 'findadoc_operator')
        vi.stubEnv('PGPASSWORD', 'fake-iam-token')
        vi.stubEnv('PGSSLROOTCERT', CA_BUNDLE)

        await expect(main(['node', 'backfillProfessionalGender.ts', '--write', '--from', 'list.csv']))
            .rejects.toThrow(/confirm-production/)
    })
})
