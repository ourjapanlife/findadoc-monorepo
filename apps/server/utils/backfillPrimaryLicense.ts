import { pathToFileURL } from 'node:url'
import { Kysely, PostgresDialect } from 'kysely'
import pg from 'pg'
import { Degree, Specialty, SpecialtyCategory } from '@findadoc/graphql'
import { SPECIALTY_GROUP } from '@findadoc/utils'
import { clinicalLicensesIn, knownDegrees, listedDegrees } from '../src/licenses/professionalLicense.js'
import type { Database } from '../src/typeDefs/kyselyTypes.js'
import { asJsonb } from './dbUtils.js'
import { assertScriptWriteAllowed, describeScriptTarget, scriptDatabaseConfig } from './scriptDatabase.js'

/**
 * Give every professional without one a primary clinical license.
 *
 * - MD and DO: MD, as the license review recommended.
 * - Any other set of clinical licenses: the one listed first in the submitted degrees.
 * - No clinical license: DDS when every specialty is dental, MD when every specialty is one a
 *   physician practises. The license goes first in `degrees`, so the listing shows it.
 * - Anything else (no specialty, a mix of dental and medical, or a specialty such as optometry,
 *   physiotherapy, or pharmacy that is not an MD's) is reported by id for a moderator to set.
 *
 * A filled row leaves the license review queue. Only a row that still has no primary license
 * changes, so a moderator's choice made during the run is kept.
 *
 * Dry-run unless `--write` is passed. Reports counts and ids only.
 * Usage: backfillPrimaryLicense.ts [--write --confirm-production]
 */

export const PrimaryLicenseSource = {
    MdOverDo: 'md_over_do',
    FirstListed: 'first_listed',
    OnlyLicense: 'only_license',
    DentalSpecialties: 'dental_specialties',
    MedicalSpecialties: 'medical_specialties'
} as const

export type PrimaryLicenseSourceValue = typeof PrimaryLicenseSource[keyof typeof PrimaryLicenseSource]

export const UnresolvedReason = {
    NoSpecialty: 'no_specialty',
    MixedSpecialties: 'mixed_specialties',
    NonPhysicianSpecialty: 'non_physician_specialty'
} as const

export type UnresolvedReasonValue = typeof UnresolvedReason[keyof typeof UnresolvedReason]

export type PrimaryLicensePlan =
    | { primaryLicense: Degree, source: PrimaryLicenseSourceValue, degrees: Degree[] }
    | { primaryLicense: null, reason: UnresolvedReasonValue }

/** Specialties a licensed professional other than an MD practises, so MD is never guessed for them. */
const NON_PHYSICIAN_SPECIALTIES: ReadonlySet<string> = new Set([
    Specialty.Optometry,
    Specialty.Physiotherapy,
    Specialty.Pharmacy
])

function isDental(specialty: string): boolean {
    return SPECIALTY_GROUP[specialty as Specialty] === SpecialtyCategory.Dental
}

function fromSpecialties(specialties: readonly string[], listed: Degree[]): PrimaryLicensePlan {
    const known = specialties.filter(specialty => specialty in SPECIALTY_GROUP)
    if (known.length === 0) {
        return { primaryLicense: null, reason: UnresolvedReason.NoSpecialty }
    }
    if (known.every(isDental)) {
        return { primaryLicense: Degree.Dds, source: PrimaryLicenseSource.DentalSpecialties, degrees: [Degree.Dds, ...listed] }
    }
    if (known.some(isDental)) {
        return { primaryLicense: null, reason: UnresolvedReason.MixedSpecialties }
    }
    if (known.some(specialty => NON_PHYSICIAN_SPECIALTIES.has(specialty))) {
        return { primaryLicense: null, reason: UnresolvedReason.NonPhysicianSpecialty }
    }
    return { primaryLicense: Degree.Md, source: PrimaryLicenseSource.MedicalSpecialties, degrees: [Degree.Md, ...listed] }
}

/** The primary license one professional gets, and the degrees to store with it. */
export function planPrimaryLicense(
    degrees: readonly string[] | null | undefined,
    specialties: readonly string[] | null | undefined
): PrimaryLicensePlan {
    const listed = listedDegrees(degrees)
    const clinical = clinicalLicensesIn(knownDegrees(degrees))
    const [first] = clinical

    if (first === undefined) {
        return fromSpecialties(Array.isArray(specialties) ? specialties : [], listed)
    }
    if (clinical.includes(Degree.Md) && clinical.includes(Degree.Do)) {
        return { primaryLicense: Degree.Md, source: PrimaryLicenseSource.MdOverDo, degrees: listed }
    }
    return {
        primaryLicense: first,
        source: clinical.length === 1 ? PrimaryLicenseSource.OnlyLicense : PrimaryLicenseSource.FirstListed,
        degrees: listed
    }
}

export type PrimaryLicenseReport = {
    write: boolean
    missing: number
    toSet: Record<PrimaryLicenseSourceValue, number>
    sampleIds: Partial<Record<PrimaryLicenseSourceValue, string[]>>
    unresolved: Record<UnresolvedReasonValue, number>
    unresolvedIds: string[]
    updated: number
}

const SAMPLE_SIZE = 5
/** Rows per read, so the scan never becomes one unbounded query. */
export const CHUNK_SIZE = 500

/** An error this script raises itself. Its message holds no row value, host, port, or path. */
export class PrimaryLicenseBackfillError extends Error {
    override name = 'PrimaryLicenseBackfillError'
}

const GUARD_MESSAGES: readonly (readonly [string, string])[] = [
    ['This writes to PRODUCTION', 'This writes to PRODUCTION. Run the dry-run first, then add --confirm-production.'],
    ['This role can only read', 'This role can only read. Start it with pnpm db:prod --role operator.'],
    ['Run production scripts through pnpm db:prod', 'Run production scripts through pnpm db:prod.'],
    ['The production connection is incomplete', 'The production connection is incomplete. Use pnpm db:prod.'],
    ['Scripts only reach a remote database', 'A remote database needs pnpm db:prod. Check PGHOST.'],
    ['PGPORT must be a port number', 'PGPORT must be a port number. Check PGPORT.']
]

/** Runs a shared target guard, and turns a failure it knows into a fixed message with no host or path. */
function guard<T>(check: () => T): T {
    try {
        return check()
    } catch (error) {
        const message = error instanceof Error ? error.message : ''
        const known = GUARD_MESSAGES.find(([start]) => message.startsWith(start))
        if (known !== undefined) {
            throw new PrimaryLicenseBackfillError(known[1])
        }
        throw error
    }
}

/** What the CLI prints when the run fails: this script's own message, or another error's code alone. */
export function failureReason(error: unknown): string {
    if (error instanceof PrimaryLicenseBackfillError) {
        return error.message
    }
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    return typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? `error ${code}` : 'unexpected error'
}

type MissingRow = { id: string, degrees: string[] | null, specialties: string[] | null }

async function rowsWithoutPrimaryLicense(db: Kysely<Database>): Promise<MissingRow[]> {
    const rows: MissingRow[] = []
    let after: string | undefined
    for (;;) {
        const startAfter = after
        const chunk = await db.selectFrom('hps')
            .select(['id', 'degrees', 'specialties'])
            .where('primary_license', 'is', null)
            .$if(startAfter !== undefined, query => query.where('id', '>', startAfter ?? ''))
            .orderBy('id')
            .limit(CHUNK_SIZE)
            .execute()
        rows.push(...chunk.map(row => ({
            id: row.id,
            degrees: Array.isArray(row.degrees) ? row.degrees : null,
            specialties: Array.isArray(row.specialties) ? row.specialties : null
        })))
        const last = chunk.at(-1)
        if (last === undefined || chunk.length < CHUNK_SIZE) {
            return rows
        }
        after = last.id
    }
}

function emptyCounts<T extends string>(keys: readonly T[]): Record<T, number> {
    return Object.fromEntries(keys.map(key => [key, 0])) as Record<T, number>
}

/** Plans and, with `write`, sets the primary license on every professional that has none. */
export async function backfillPrimaryLicense(db: Kysely<Database>, write: boolean): Promise<PrimaryLicenseReport> {
    const missing = await rowsWithoutPrimaryLicense(db)
    const report: PrimaryLicenseReport = {
        write,
        missing: missing.length,
        toSet: emptyCounts(Object.values(PrimaryLicenseSource)),
        sampleIds: {},
        unresolved: emptyCounts(Object.values(UnresolvedReason)),
        unresolvedIds: [],
        updated: 0
    }
    const toSet: { id: string, primaryLicense: Degree, degrees: Degree[] }[] = []

    for (const row of missing) {
        const plan = planPrimaryLicense(row.degrees, row.specialties)
        if (plan.primaryLicense === null) {
            report.unresolved[plan.reason] += 1
            report.unresolvedIds.push(row.id)
            continue
        }
        report.toSet[plan.source] += 1
        const samples = report.sampleIds[plan.source] ?? []
        if (samples.length < SAMPLE_SIZE) {
            report.sampleIds[plan.source] = [...samples, row.id]
        }
        toSet.push({ id: row.id, primaryLicense: plan.primaryLicense, degrees: plan.degrees })
    }

    if (write && toSet.length > 0) {
        report.updated = await db.transaction().execute(async transaction => {
            let updated = 0
            for (const row of toSet) {
                // Compare-and-set: a license a moderator picked in the meantime is kept.
                const result = await transaction.updateTable('hps')
                    .set({
                        primary_license: row.primaryLicense,
                        degrees: asJsonb(row.degrees),
                        license_review: null,
                        license_recommendation: null,
                        updated_date: new Date().toISOString()
                    })
                    .where('id', '=', row.id)
                    .where('primary_license', 'is', null)
                    .executeTakeFirst()
                updated += Number(result.numUpdatedRows)
            }
            return updated
        })
    }

    return report
}

/** A database for this script: one connection to the target that scriptDatabaseConfig allows. */
export function scriptKysely(): Kysely<Database> {
    return new Kysely<Database>({
        dialect: new PostgresDialect({ pool: new pg.Pool({ ...guard(scriptDatabaseConfig), max: 1 }) })
    })
}

export async function main(argv: readonly string[] = process.argv): Promise<void> {
    const write = argv.includes('--write')
    guard(() => assertScriptWriteAllowed(write, argv))
    // eslint-disable-next-line no-console -- a CLI report of the target, like the other backfills
    console.log(describeScriptTarget(write))
    const db = scriptKysely()

    try {
        const report = await backfillPrimaryLicense(db, write)
        // eslint-disable-next-line no-console -- counts and ids only
        console.log(JSON.stringify(report, null, 2))
        if (!write && report.missing > report.unresolvedIds.length) {
            // eslint-disable-next-line no-console -- CLI hint for the operator
            console.log('Dry-run only. Re-run with --write to set these licenses.')
        }
    } finally {
        await db.destroy()
    }
}

const isDirectRun = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href

if (isDirectRun) {
    main().catch(error => {
        // eslint-disable-next-line no-console -- failureReason prints no row value or path
        console.error(`backfillPrimaryLicense failed: ${failureReason(error)}`)
        process.exitCode = 1
    })
}
