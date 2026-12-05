import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { faker } from '@faker-js/faker'
import { Degree, Locale, Specialty } from '@findadoc/graphql'
import {
    backfillPrimaryLicense,
    failureReason,
    main,
    planPrimaryLicense,
    PrimaryLicenseBackfillError,
    PrimaryLicenseSource,
    scriptKysely,
    UnresolvedReason
} from '../utils/backfillPrimaryLicense.js'
import { asJsonb } from '../utils/dbUtils.js'

const CA_BUNDLE = fileURLToPath(new URL('../certs/rds-ap-northeast-1-bundle.pem', import.meta.url))

function caught(run: () => unknown): unknown {
    try {
        run()
    } catch (error) {
        return error
    }
    throw new Error('expected the call to throw')
}

describe('planPrimaryLicense', () => {
    it('picks MD over DO, as the license review recommended', () => {
        expect(planPrimaryLicense([Degree.Do, Degree.Md, Degree.PhD], [Specialty.Surgery])).toEqual({
            primaryLicense: Degree.Md,
            source: PrimaryLicenseSource.MdOverDo,
            degrees: [Degree.Do, Degree.Md, Degree.PhD]
        })
    })

    it('picks the clinical license listed first for any other set, and keeps every degree', () => {
        expect(planPrimaryLicense([Degree.Mph, Degree.Dmd, Degree.Dds], [])).toMatchObject({
            primaryLicense: Degree.Dmd,
            source: PrimaryLicenseSource.FirstListed,
            degrees: [Degree.Mph, Degree.Dmd, Degree.Dds]
        })
        expect(planPrimaryLicense([Degree.Np, Degree.Md], [])).toMatchObject({ primaryLicense: Degree.Np })
    })

    it('takes a single clinical license as it is', () => {
        expect(planPrimaryLicense([Degree.Od], [])).toMatchObject({
            primaryLicense: Degree.Od,
            source: PrimaryLicenseSource.OnlyLicense
        })
    })

    it('gives DDS to a professional whose every specialty is dental, listed first in degrees', () => {
        expect(planPrimaryLicense([Degree.PhD], [Specialty.Dentistry, Specialty.Orthodontics])).toEqual({
            primaryLicense: Degree.Dds,
            source: PrimaryLicenseSource.DentalSpecialties,
            degrees: [Degree.Dds, Degree.PhD]
        })
    })

    it('gives MD to a professional whose every specialty is a physician specialty', () => {
        expect(planPrimaryLicense([], [Specialty.InternalMedicine, Specialty.Pediatrics])).toEqual({
            primaryLicense: Degree.Md,
            source: PrimaryLicenseSource.MedicalSpecialties,
            degrees: [Degree.Md]
        })
    })

    it('leaves a row it cannot read for a moderator', () => {
        expect(planPrimaryLicense([], [])).toEqual({ primaryLicense: null, reason: UnresolvedReason.NoSpecialty })
        expect(planPrimaryLicense(null, [Specialty.Dentistry, Specialty.Surgery]))
            .toEqual({ primaryLicense: null, reason: UnresolvedReason.MixedSpecialties })
        expect(planPrimaryLicense([Degree.Mph], [Specialty.Optometry]))
            .toEqual({ primaryLicense: null, reason: UnresolvedReason.NonPhysicianSpecialty })
        expect(planPrimaryLicense([], [Specialty.Pharmacy, Specialty.InternalMedicine]))
            .toEqual({ primaryLicense: null, reason: UnresolvedReason.NonPhysicianSpecialty })
    })
})

describe('backfillPrimaryLicense', () => {
    afterEach(() => {
        vi.unstubAllEnvs()
    })

    async function insertProfessional(
        db: ReturnType<typeof scriptKysely>,
        row: { degrees: Degree[], specialties: Specialty[], primaryLicense: Degree | null }
    ): Promise<string> {
        const now = new Date().toISOString()
        const inserted = await db.insertInto('hps').values({
            names: asJsonb([
                { locale: Locale.EnUs, firstName: faker.person.firstName(), lastName: faker.person.lastName() },
                { locale: Locale.JaJp, firstName: '太郎', lastName: '仮名' }
            ]),
            additional_info_for_patients: null,
            degrees: asJsonb(row.degrees),
            primary_license: row.primaryLicense,
            additional_credentials: asJsonb([]),
            license_review: row.primaryLicense === null ? 'NEEDS_REVIEW' : null,
            license_recommendation: row.primaryLicense === null ? 'MD' : null,
            name_review: null,
            specialties: asJsonb(row.specialties),
            spoken_languages: asJsonb([Locale.JaJp]),
            email: null,
            created_date: now,
            updated_date: now,
            firestore_id: null
        }).returning('id').executeTakeFirstOrThrow()
        return inserted.id
    }

    it('reports in a dry run, then sets each license once and keeps a license already set', async () => {
        const db = scriptKysely()
        try {
            const dualId = await insertProfessional(db, {
                degrees: [Degree.Md, Degree.Do], specialties: [Specialty.Surgery], primaryLicense: null
            })
            const dentalId = await insertProfessional(db, {
                degrees: [], specialties: [Specialty.Dentistry], primaryLicense: null
            })
            const unresolvedId = await insertProfessional(db, {
                degrees: [], specialties: [], primaryLicense: null
            })
            const setId = await insertProfessional(db, {
                degrees: [Degree.Do], specialties: [Specialty.Surgery], primaryLicense: Degree.Do
            })

            const dryRun = await backfillPrimaryLicense(db, false)
            expect(dryRun.updated).toBe(0)
            expect(dryRun.unresolvedIds).toContain(unresolvedId)
            // The samples are capped and the database is shared, so check the counts, not the fixture's id.
            expect(dryRun.toSet[PrimaryLicenseSource.MdOverDo]).toBeGreaterThanOrEqual(1)
            expect(dryRun.toSet[PrimaryLicenseSource.DentalSpecialties]).toBeGreaterThanOrEqual(1)

            const unchanged = await db.selectFrom('hps').select('primary_license').where('id', '=', dualId)
                .executeTakeFirstOrThrow()
            expect(unchanged.primary_license).toBeNull()

            const written = await backfillPrimaryLicense(db, true)
            expect(written.updated).toBeGreaterThanOrEqual(2)

            const rows = await db.selectFrom('hps')
                .select(['id', 'primary_license', 'degrees', 'license_review', 'license_recommendation'])
                .where('id', 'in', [dualId, dentalId, unresolvedId, setId])
                .execute()
            const byId = new Map(rows.map(row => [row.id, row]))
            expect(byId.get(dualId)).toMatchObject({
                primary_license: Degree.Md,
                degrees: [Degree.Md, Degree.Do],
                license_review: null,
                license_recommendation: null
            })
            expect(byId.get(dentalId)).toMatchObject({ primary_license: Degree.Dds, degrees: [Degree.Dds] })
            expect(byId.get(unresolvedId)?.primary_license).toBeNull()
            expect(byId.get(setId)?.primary_license).toBe(Degree.Do)

            const again = await backfillPrimaryLicense(db, false)
            expect(again.unresolvedIds).toContain(unresolvedId)
            expect(again.missing).toBe(again.unresolvedIds.length)
        } finally {
            await db.destroy()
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

        const run = main(['node', 'backfillPrimaryLicense.ts', '--write'])
        await expect(run).rejects.toThrow(/confirm-production/)
        expect(failureReason(await run.catch((error: unknown) => error))).toMatch(/--confirm-production/)
    })

    it('says to check PGHOST without printing the remote host', () => {
        vi.stubEnv('FINDADOC_DB_TARGET', '')
        vi.stubEnv('PGHOST', 'private-db.internal.example')

        const reason = failureReason(caught(() => scriptKysely()))
        expect(reason).toMatch(/Check PGHOST/)
        expect(reason).not.toContain('private-db')
    })
})

describe('failureReason', () => {
    it('prints the message the script raised itself', () => {
        expect(failureReason(new PrimaryLicenseBackfillError('Run production scripts through pnpm db:prod.')))
            .toBe('Run production scripts through pnpm db:prod.')
    })

    it('prints only the code of a database error, never its message', () => {
        expect(failureReason(Object.assign(new Error('secret row'), { code: '23505' }))).toBe('error 23505')
        expect(failureReason(new Error('duplicate key value (id)=(secret)'))).toBe('unexpected error')
    })
})
