import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import pg from 'pg'
import { Gender } from '@findadoc/graphql'
import { isGender } from '../src/validation/validationHealthcareProfessional.js'
import { assertScriptWriteAllowed, describeScriptTarget, scriptDatabaseConfig } from './scriptDatabase.js'

/**
 * Set the gender a clinic's own site states for a professional (#224).
 *
 * The list is a local CSV with the header `hps_id,gender`, reviewed by a person: one row per
 * professional whose clinic page says 女性医師, 男性医師, or uses she or he about that doctor. It is
 * never guessed from a name or a photo, and it is not committed, because it is production data.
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

/**
 * Reads the reviewed list. Throws on a bad line, a duplicate id, or UNKNOWN, so a typo stops the
 * run instead of skipping a row. The error names the line number, not its contents.
 */
export function parseGenderList(csv: string): GenderAssignment[] {
    const lines = csv.split(/\r?\n/).map(line => line.trim()).filter(line => line !== '')
    const [header, ...rows] = lines
    if (header === undefined || !/^hps_id,gender(,|$)/.test(header)) {
        throw new Error('The list needs the header hps_id,gender.')
    }

    const seen = new Set<string>()
    return rows.map((line, index) => {
        const [id = '', gender = ''] = line.split(',').map(cell => cell.trim())
        if (!UUID.test(id) || !isGender(gender) || !SETTABLE.includes(gender) || seen.has(id)) {
            throw new Error(`Line ${index + 2} of the list is not a new hps_id with FEMALE, MALE, or UNSPECIFIED.`)
        }
        seen.add(id)
        return { id, gender }
    })
}

type Row = { id: string, gender: string }

/** Plans and, with `write`, applies the list on an open connection. */
export async function backfillProfessionalGender(
    client: pg.ClientBase,
    assignments: readonly GenderAssignment[],
    write: boolean
): Promise<ProfessionalGenderReport> {
    const ids = assignments.map(assignment => assignment.id)
    const result = await client.query<Row>('select id, gender from hps where id = any($1::uuid[])', [ids])
    const stored = new Map(result.rows.map(row => [row.id, row.gender]))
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
        await client.query('begin')
        try {
            for (const assignment of toSet) {
                // Compare-and-set: a professional a moderator set in the meantime keeps that answer.
                const update = await client.query(`
                    update hps set gender = $1, updated_date = now()
                    where id = $2 and gender = $3
                `, [assignment.gender, assignment.id, Gender.Unknown])
                report.updated += update.rowCount ?? 0
            }
            await client.query('commit')
        } catch (error) {
            await client.query('rollback')
            throw error
        }
    }

    return report
}

function listPath(argv: readonly string[]): string {
    const index = argv.indexOf('--from')
    const file = index === -1 ? undefined : argv[index + 1]
    if (file === undefined || file.startsWith('--')) {
        throw new Error('Pass the reviewed list with --from <file.csv>.')
    }
    return file
}

export async function main(argv: readonly string[] = process.argv): Promise<void> {
    const write = argv.includes('--write')
    assertScriptWriteAllowed(write, argv)
    const assignments = parseGenderList(readFileSync(listPath(argv), 'utf8'))
    // eslint-disable-next-line no-console -- a CLI report of the target, like the other backfills
    console.log(describeScriptTarget(write))
    const client = new pg.Client(scriptDatabaseConfig())
    await client.connect()

    try {
        const report = await backfillProfessionalGender(client, assignments, write)
        // eslint-disable-next-line no-console -- counts and ids only
        console.log(JSON.stringify(report, null, 2))
        if (!write && report.toSet > 0) {
            // eslint-disable-next-line no-console -- CLI hint for the operator
            console.log('Dry-run only. Re-run with --write to set these genders.')
        }
    } finally {
        await client.end()
    }
}

const isDirectRun = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(process.argv[1]).href

if (isDirectRun) {
    main().catch(error => {
        // A database error can repeat row values, so only this script's own messages are printed.
        const reason = error instanceof pg.DatabaseError || !(error instanceof Error) ? 'database error' : error.message
        // eslint-disable-next-line no-console -- see above: no row values
        console.error(`backfillProfessionalGender failed: ${reason}`)
        process.exitCode = 1
    })
}
