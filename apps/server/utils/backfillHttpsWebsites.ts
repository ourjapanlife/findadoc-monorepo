import { pathToFileURL } from 'node:url'
import { Kysely, PostgresDialect, sql } from 'kysely'
import pg from 'pg'
import { isValidWebsite } from '@findadoc/utils'
import type { Database } from '../src/typeDefs/kyselyTypes.js'
import { assertScriptWriteAllowed, describeScriptTarget, scriptDatabaseConfig } from './scriptDatabase.js'

/**
 * Move a facility's stored `http://` website to `https://`.
 *
 * Only the facilities listed in `HTTPS_READY_FACILITY_IDS` change. Each was checked by hand on
 * 2026-12-14: its https address answered 200 on the same host with a valid certificate. The other
 * stored http websites have broken https or no site at all, so a moderator fixes those instead.
 *
 * Only the scheme changes. A row whose website is no longer the http value read here (a moderator
 * edited it during the run) is left alone. Dry-run unless `--write` is passed. Reports counts and
 * ids only, never a website.
 * Usage: backfillHttpsWebsites.ts [--write --confirm-production]
 */

export const HTTPS_READY_FACILITY_IDS: readonly string[] = [
    '02c3641b-a261-4d9e-bed2-0028d65461de',
    '0c6f9b7c-44aa-4f20-9c65-df23a33f7206',
    '372e3f6f-62ce-494a-b7d9-ff8a631e269c',
    '496c1172-1a99-46d3-a444-570099a78810',
    '5460625e-e72f-48a2-8139-b719fdefef5e',
    '917f0839-cb54-45c2-8bd1-1bf99609f4ab',
    'ae495457-0768-487d-a77e-1b077dd04b40',
    'b80b5ca2-df0b-481f-8162-9ada3215e53c',
    'b8fdde43-6e77-4e5c-8829-5aeab90d3752',
    'daebfda6-6d6c-4429-ba23-5130643f3f9b',
    'fdafc480-a56b-4280-a374-6e562a002b8d'
]

export const SkipReason = {
    NotFound: 'not_found',
    AlreadyHttps: 'already_https',
    NotHttp: 'not_http',
    InvalidAfterChange: 'invalid_after_change'
} as const

export type SkipReasonValue = typeof SkipReason[keyof typeof SkipReason]

export type WebsitePlan = { website: string } | { website: null, reason: SkipReasonValue }

const HTTP_SCHEME = /^http:\/\//i
const HTTPS_SCHEME = /^https:\/\//i

/** The https website for a stored http one, or why the row is skipped. */
export function planHttpsWebsite(stored: string | null | undefined): WebsitePlan {
    const website = (stored ?? '').trim()
    if (HTTPS_SCHEME.test(website)) {
        return { website: null, reason: SkipReason.AlreadyHttps }
    }
    if (!HTTP_SCHEME.test(website)) {
        return { website: null, reason: SkipReason.NotHttp }
    }
    const https = website.replace(HTTP_SCHEME, 'https://')
    if (!isValidWebsite(https)) {
        return { website: null, reason: SkipReason.InvalidAfterChange }
    }
    return { website: https }
}

export type HttpsWebsiteReport = {
    write: boolean
    listed: number
    toChange: number
    toChangeIds: string[]
    skipped: Record<SkipReasonValue, number>
    skippedIds: Partial<Record<SkipReasonValue, string[]>>
    updated: number
}

/** An error this script raises itself. Its message holds no row value, host, port, or path. */
export class HttpsWebsiteBackfillError extends Error {
    override name = 'HttpsWebsiteBackfillError'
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
            throw new HttpsWebsiteBackfillError(known[1])
        }
        throw error
    }
}

/** What the CLI prints when the run fails: this script's own message, or another error's code alone. */
export function failureReason(error: unknown): string {
    if (error instanceof HttpsWebsiteBackfillError) {
        return error.message
    }
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    return typeof code === 'string' && /^[A-Z0-9_]+$/.test(code) ? `error ${code}` : 'unexpected error'
}

function emptyCounts(): Record<SkipReasonValue, number> {
    return Object.fromEntries(Object.values(SkipReason).map(key => [key, 0])) as Record<SkipReasonValue, number>
}

/** Plans and, with `write`, moves each listed facility's http website to https. */
export async function backfillHttpsWebsites(
    db: Kysely<Database>,
    write: boolean,
    ids: readonly string[] = HTTPS_READY_FACILITY_IDS
): Promise<HttpsWebsiteReport> {
    const report: HttpsWebsiteReport = {
        write,
        listed: ids.length,
        toChange: 0,
        toChangeIds: [],
        skipped: emptyCounts(),
        skippedIds: {},
        updated: 0
    }
    const skip = (id: string, reason: SkipReasonValue) => {
        report.skipped[reason] += 1
        report.skippedIds[reason] = [...report.skippedIds[reason] ?? [], id]
    }

    const rows = ids.length === 0
        ? []
        : await db.selectFrom('facilities')
            .select(['id', sql<string | null>`contact ->> 'website'`.as('website')])
            .where('id', 'in', [...ids])
            .execute()
    const byId = new Map(rows.map(row => [row.id, row.website]))
    const toChange: { id: string, from: string, to: string }[] = []

    for (const id of ids) {
        if (!byId.has(id)) {
            skip(id, SkipReason.NotFound)
            continue
        }
        const stored = byId.get(id) ?? null
        const plan = planHttpsWebsite(stored)
        if (plan.website === null) {
            skip(id, plan.reason)
            continue
        }
        toChange.push({ id, from: stored ?? '', to: plan.website })
    }
    report.toChange = toChange.length
    report.toChangeIds = toChange.map(row => row.id)

    if (write && toChange.length > 0) {
        report.updated = await db.transaction().execute(async transaction => {
            let updated = 0
            for (const row of toChange) {
                // Compare-and-set: a website a moderator changed in the meantime is kept.
                const result = await transaction.updateTable('facilities')
                    .set({
                        contact: sql`jsonb_set(contact, '{website}', to_jsonb(${row.to}::text))`,
                        updated_date: new Date().toISOString()
                    })
                    .where('id', '=', row.id)
                    .where(sql`contact ->> 'website'`, '=', row.from)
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
        const report = await backfillHttpsWebsites(db, write)
        // eslint-disable-next-line no-console -- counts and ids only
        console.log(JSON.stringify(report, null, 2))
        if (!write && report.toChange > 0) {
            // eslint-disable-next-line no-console -- CLI hint for the operator
            console.log('Dry-run only. Re-run with --write to move these websites to https.')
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
        console.error(`backfillHttpsWebsites failed: ${failureReason(error)}`)
        process.exitCode = 1
    })
}
