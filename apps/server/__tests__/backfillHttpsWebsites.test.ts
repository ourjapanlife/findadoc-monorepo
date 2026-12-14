import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { sql } from 'kysely'
import { faker } from '@faker-js/faker'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import * as facilityService from '../src/services/facilityService.js'
import {
    backfillHttpsWebsites,
    failureReason,
    HttpsWebsiteBackfillError,
    main,
    planHttpsWebsite,
    scriptKysely,
    SkipReason
} from '../utils/backfillHttpsWebsites.js'
import { removeTestFacility } from './fixtures/removeTestFacility.js'

const CA_BUNDLE = fileURLToPath(new URL('../certs/rds-ap-northeast-1-bundle.pem', import.meta.url))
const MODERATOR = 'test|moderator'

describe('planHttpsWebsite', () => {
    it('changes only the scheme of an http website', () => {
        expect(planHttpsWebsite('http://clinic.example.jp/en/')).toEqual({ website: 'https://clinic.example.jp/en/' })
        expect(planHttpsWebsite('HTTP://clinic.example.jp')).toEqual({ website: 'https://clinic.example.jp' })
    })

    it('leaves a website that is already https, has no scheme, or is empty', () => {
        expect(planHttpsWebsite('https://clinic.example.jp'))
            .toEqual({ website: null, reason: SkipReason.AlreadyHttps })
        // No scheme: the site may not answer on https, so a moderator decides.
        expect(planHttpsWebsite('clinic.example.jp')).toEqual({ website: null, reason: SkipReason.NotHttp })
        expect(planHttpsWebsite('')).toEqual({ website: null, reason: SkipReason.NotHttp })
        expect(planHttpsWebsite(null)).toEqual({ website: null, reason: SkipReason.NotHttp })
    })

    it('skips a website the shared check would refuse after the change', () => {
        expect(planHttpsWebsite('http://not a host')).toEqual({ website: null, reason: SkipReason.InvalidAfterChange })
    })
})

describe('backfillHttpsWebsites', () => {
    const createdIds: string[] = []
    const db = scriptKysely()

    afterEach(() => {
        vi.unstubAllEnvs()
    })

    afterAll(async () => {
        await Promise.all(createdIds.map(id => removeTestFacility(id)))
        await db.destroy()
    })

    async function facilityWithWebsite(website: string): Promise<string> {
        const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), MODERATOR)
        expect(created.hasErrors).toBe(false)
        const id = created.data.id
        createdIds.push(id)
        // Stored as an older row would be, outside the API's checks.
        await db.updateTable('facilities')
            .set({ contact: sql`jsonb_set(contact, '{website}', to_jsonb(${website}::text))` })
            .where('id', '=', id)
            .execute()
        return id
    }

    async function storedWebsite(id: string): Promise<string | null> {
        const row = await db.selectFrom('facilities')
            .select(sql<string | null>`contact ->> 'website'`.as('website'))
            .where('id', '=', id)
            .executeTakeFirstOrThrow()
        return row.website
    }

    it('reports in a dry run, then moves only the listed http websites to https', async () => {
        const host = faker.internet.domainName()
        const httpId = await facilityWithWebsite(`http://${host}/clinic`)
        const httpsId = await facilityWithWebsite(`https://${faker.internet.domainName()}`)
        const unlistedId = await facilityWithWebsite(`http://${faker.internet.domainName()}`)
        const missingId = faker.string.uuid()
        const ids = [httpId, httpsId, missingId]

        const dryRun = await backfillHttpsWebsites(db, false, ids)
        expect(dryRun).toMatchObject({ listed: 3, toChange: 1, toChangeIds: [httpId], updated: 0 })
        expect(dryRun.skippedIds).toEqual({ [SkipReason.AlreadyHttps]: [httpsId], [SkipReason.NotFound]: [missingId] })
        expect(await storedWebsite(httpId)).toBe(`http://${host}/clinic`)

        const written = await backfillHttpsWebsites(db, true, ids)
        expect(written.updated).toBe(1)
        expect(await storedWebsite(httpId)).toBe(`https://${host}/clinic`)
        expect(await storedWebsite(unlistedId)).toMatch(/^http:\/\//)

        const again = await backfillHttpsWebsites(db, false, ids)
        expect(again.toChange).toBe(0)
    })

    it('keeps a website a moderator changed after the plan was read', async () => {
        const id = await facilityWithWebsite(`http://${faker.internet.domainName()}`)
        const edited = `https://${faker.internet.domainName()}`
        const racing = scriptKysely()
        try {
            const plan = await backfillHttpsWebsites(racing, false, [id])
            expect(plan.toChange).toBe(1)
            await db.updateTable('facilities')
                .set({ contact: sql`jsonb_set(contact, '{website}', to_jsonb(${edited}::text))` })
                .where('id', '=', id)
                .execute()
            const written = await backfillHttpsWebsites(racing, true, [id])
            expect(written.updated).toBe(0)
            expect(await storedWebsite(id)).toBe(edited)
        } finally {
            await racing.destroy()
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

        const run = main(['node', 'backfillHttpsWebsites.ts', '--write'])
        await expect(run).rejects.toThrow(/confirm-production/)
        expect(failureReason(await run.catch((error: unknown) => error))).toMatch(/--confirm-production/)
    })

    it('refuses a write as the read-only role', async () => {
        vi.stubEnv('FINDADOC_DB_TARGET', 'production')
        vi.stubEnv('PGUSER', 'findadoc_readonly')

        await expect(main(['node', 'backfillHttpsWebsites.ts', '--write', '--confirm-production']))
            .rejects.toThrow(/can only read/)
    })
})

describe('failureReason', () => {
    it('prints the message the script raised itself', () => {
        expect(failureReason(new HttpsWebsiteBackfillError('Run production scripts through pnpm db:prod.')))
            .toBe('Run production scripts through pnpm db:prod.')
    })

    it('prints only the code of a database error, never its message', () => {
        expect(failureReason(Object.assign(new Error('secret row'), { code: '23505' }))).toBe('error 23505')
        expect(failureReason(new Error('duplicate key value (id)=(secret)'))).toBe('unexpected error')
    })
})
