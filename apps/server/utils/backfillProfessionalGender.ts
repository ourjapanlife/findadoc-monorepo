import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { Kysely, PostgresDialect } from 'kysely'
import pg from 'pg'
import { Gender } from '@findadoc/graphql'
import { isGender } from '../src/validation/validationHealthcareProfessional.js'
import type { Database } from '../src/typeDefs/kyselyTypes.js'
import { assertScriptWriteAllowed, describeScriptTarget, scriptDatabaseConfig } from './scriptDatabase.js'

/**
 * Set a professional's gender from a stated source (#224).
 *
 * The list is a local CSV with the header `hps_id,gender`, one row per professional. A row comes
 * from the MHLW license search (医師等資格確認検索), where the exact name and license type are
 * registered under one gender only, or from the clinic's own page saying 女性医師 or 男性医師, or
 * using she or he about that doctor. It is never guessed from a name or a photo, and it is not
 * committed, because it is production data.
 * Only a row that is still UNKNOWN changes, so a moderator's answer is never overwritten.
 *
 * Dry-run unless `--write` is passed. Reports counts and ids only.
 * Usage: backfillProfessionalGender.ts --from <file.csv> [--write --confirm-production]
 */

export type GenderAssignment = { id: string, gender: Gender }

export type ProfessionalGenderReport = {
    write: boolean
    listed: number
    toSet: number
    alreadySet: number
    notFound: number
    sampleIds: string[]
    updated: number
}

const SAMPLE_SIZE = 5
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SETTABLE: readonly Gender[] = [Gender.Female, Gender.Male, Gender.Unspecified]

/** An error this script raises itself. Its message holds no row value, host, port, or path. */
export class GenderBackfillError extends Error {
    override name = 'GenderBackfillError'
}

/**
 * What each shared target guard means, as a fixed message that names no host, port, or path.
 * A guard's own message can repeat PGHOST or PGPORT, so only these texts are ever shown.
 */
const GUARD_MESSAGES: readonly (readonly [string, string])[] = [
    ['This writes to PRODUCTION', 'This writes to PRODUCTION. Run the dry-run first, then add --confirm-production.'],
    ['This role can only read', 'This role can only read. Start it with pnpm db:prod --role operator.'],
    ['Run production scripts through pnpm db:prod', 'Run production scripts through pnpm db:prod.'],
    ['The production connection is incomplete', 'The production connection is incomplete. Use pnpm db:prod.'],
    ['Scripts only reach a remote database', 'Scripts only reach a remote database through pnpm db:prod. Check PGHOST.'],
    ['PGPORT must be a port number', 'PGPORT must be a port number. Check PGPORT.']
]

/**
 * Runs one of the shared target guards. A failure it recognises becomes a fixed message that says
 * what to do next. Anything else, such as an unreadable CA file, passes through, and the CLI prints
 * only its code.
 */
function guard<T>(check: () => T): T {
    try {
        return check()
    } catch (error) {
        const message = error instanceof Error ? error.message : ''
        const known = GUARD_MESSAGES.find(([start]) => message.startsWith(start))
        if (known !== undefined) {
            throw new GenderBackfillError(known[1])
        }
        throw error
    }
}

/**
 * What the CLI prints when the run fails: this script's own message, or for any other error its
 * code alone, because a database or file error can repeat a row value or a path.
 */
export function failureReason(error: unknown): string {
    if (error instanceof GenderBackfillError) {
        return error.message
    }
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    return typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? `error ${code}` : 'unexpected error'
}

/**
 * Reads the reviewed list. Throws on a bad line, a duplicate id, or UNKNOWN, so a typo stops the
 * run instead of skipping a row. The error names the line number, not its contents.
 */
export function parseGenderList(csv: string): GenderAssignment[] {
    const lines = csv.split(/\r?\n/).map(line => line.trim()).filter(line => line !== '')
    const [header, ...rows] = lines
    if (header === undefined || !/^hps_id,gender(,|$)/.test(header)) {
        throw new GenderBackfillError('The list needs the header hps_id,gender.')
    }

    const seen = new Set<string>()
    return rows.map((line, index) => {
        const [rawId = '', gender = ''] = line.split(',').map(cell => cell.trim())
        // Postgres returns uuids in lowercase, so compare and look up in lowercase.
        const id = rawId.toLowerCase()
        if (!UUID.test(id) || !isGender(gender) || !SETTABLE.includes(gender) || seen.has(id)) {
            throw new GenderBackfillError(
                `Line ${index + 2} of the list is not a new hps_id with FEMALE, MALE, or UNSPECIFIED.`
            )
        }
        seen.add(id)
        return { id, gender }
    })
}

/** Ids per query, so a long list never becomes one unbounded read (#224). */
export const CHUNK_SIZE = 500

/** Plans and, with `write`, applies the list. Reads and writes one bounded chunk of ids at a time. */
export async function backfillProfessionalGender(
    db: Kysely<Database>,
    assignments: readonly GenderAssignment[],
    write: boolean
): Promise<ProfessionalGenderReport> {
    const stored = new Map<string, string>()
    for (let start = 0; start < assignments.length; start += CHUNK_SIZE) {
        const ids = assignments.slice(start, start + CHUNK_SIZE).map(assignment => assignment.id)
        const rows = await db.selectFrom('hps').select(['id', 'gender']).where('id', 'in', ids)
            .limit(ids.length).execute()
        for (const row of rows) {
            stored.set(row.id, row.gender)
        }
    }
    const toSet = assignments.filter(assignment => stored.get(assignment.id) === Gender.Unknown)

    const report: ProfessionalGenderReport = {
        write,
        listed: assignments.length,
        toSet: toSet.length,
        alreadySet: assignments.filter(assignment => {
            const gender = stored.get(assignment.id)
            return gender !== undefined && gender !== Gender.Unknown
        }).length,
        notFound: assignments.filter(assignment => !stored.has(assignment.id)).length,
        sampleIds: toSet.slice(0, SAMPLE_SIZE).map(assignment => assignment.id),
        updated: 0
    }

    if (write && toSet.length > 0) {
        report.updated = await db.transaction().execute(async transaction => {
            let updated = 0
            for (const assignment of toSet) {
                // Compare-and-set: a professional a moderator set in the meantime keeps that answer.
                const result = await transaction.updateTable('hps')
                    .set({ gender: assignment.gender, updated_date: new Date().toISOString() })
                    .where('id', '=', assignment.id)
                    .where('gender', '=', Gender.Unknown)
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

function listPath(argv: readonly string[]): string {
    const index = argv.indexOf('--from')
    const file = index === -1 ? undefined : argv[index + 1]
    if (file === undefined || file.startsWith('--')) {
        throw new GenderBackfillError('Pass the reviewed list with --from <file.csv>.')
    }
    return file
}

export async function main(argv: readonly string[] = process.argv): Promise<void> {
    const write = argv.includes('--write')
    guard(() => assertScriptWriteAllowed(write, argv))
    const assignments = parseGenderList(readFileSync(listPath(argv), 'utf8'))
    // eslint-disable-next-line no-console -- a CLI report of the target, like the other backfills
    console.log(describeScriptTarget(write))
    const db = scriptKysely()

    try {
        const report = await backfillProfessionalGender(db, assignments, write)
        // eslint-disable-next-line no-console -- counts and ids only
        console.log(JSON.stringify(report, null, 2))
        if (!write && report.toSet > 0) {
            // eslint-disable-next-line no-console -- CLI hint for the operator
            console.log('Dry-run only. Re-run with --write to set these genders.')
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
        console.error(`backfillProfessionalGender failed: ${failureReason(error)}`)
        process.exitCode = 1
    })
}
