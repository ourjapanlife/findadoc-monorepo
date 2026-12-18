import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { Kysely, PostgresDialect, type Transaction } from 'kysely'
import pg from 'pg'
import {
    Degree,
    FacilityVerificationStatus,
    Gender,
    Locale,
    PaymentType,
    type ContactInput
} from '@findadoc/graphql'
import type { Database } from '../src/typeDefs/kyselyTypes.js'
import { asJsonb } from './dbUtils.js'
import { assertScriptWriteAllowed, describeScriptTarget, scriptDatabaseConfig } from './scriptDatabase.js'

/**
 * Test clinics: hidden clinics on production for trying the clinics dashboard and listing
 * verification without a real clinic (supabase/migrations/20261218100000_test_listings.sql).
 *
 *   create --label <who> --phone <number> [--email <address>] [--website <url>]
 *       A hidden test clinic in Minato with one test doctor. The phone is the number a
 *       moderator calls for the claim's contact check, so use the tester's own. A website on the
 *       tester's email domain lets the contact check pass by email instead.
 *   reset --facility <id>
 *       Takes a test clinic back to unclaimed: deletes its claims, owner and staff, verification,
 *       change requests, and doctor invites, so the claim can be tried again.
 *   remove --facility <id>
 *       Deletes a test clinic and its test doctors.
 *
 * Every command is a dry-run unless `--write` is passed; production also needs
 * `--confirm-production`. reset and remove refuse any clinic that is not a test clinic.
 *
 * A claim document uploaded to a test clinic stays in S3 after reset or remove, until the
 * bucket's 365-day expiry rule for uploads/claim/ deletes it.
 */

const TEST_CITY_SLUG = 'minato'
const TEST_CITY_LG_CODE = '131032'
export const TEST_HIDDEN_REASON = 'Test clinic for the clinics dashboard and listing verification. Not a real clinic.'
const SCRIPT_ACTOR = 'script:test-clinics'
const MAX_LABEL_LENGTH = 40
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type CreateOptions = { label: string, phone: string, email: string | null, website: string | null }

export type Command =
    | { kind: 'create', options: CreateOptions }
    | { kind: 'reset', facilityId: string }
    | { kind: 'remove', facilityId: string }

function flagValue(argv: readonly string[], flag: string): string | null {
    const index = argv.indexOf(flag)
    const value = index === -1 ? undefined : argv[index + 1]
    return value === undefined || value.startsWith('--') ? null : value.trim()
}

/** Reads the command line. Throws with a message for the operator when something is missing. */
export function parseCommand(argv: readonly string[]): Command {
    const kind = argv.find(arg => arg === 'create' || arg === 'reset' || arg === 'remove')
    if (kind === 'create') {
        const label = flagValue(argv, '--label') ?? ''
        const phone = flagValue(argv, '--phone') ?? ''
        if (label === '' || label.length > MAX_LABEL_LENGTH) {
            throw new Error(`create needs --label, at most ${MAX_LABEL_LENGTH} characters.`)
        }
        if (!/^\+?[0-9][0-9 -]{6,18}[0-9]$/.test(phone)) {
            throw new Error('create needs --phone, the number the moderator calls, such as +819012345678.')
        }
        const website = flagValue(argv, '--website')
        if (website !== null && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(website)) {
            throw new Error('--website must be an https address.')
        }
        return {
            kind,
            options: { label, phone: phone.replace(/[\s-]/g, ''), email: flagValue(argv, '--email'), website }
        }
    }
    if (kind === 'reset' || kind === 'remove') {
        const facilityId = flagValue(argv, '--facility') ?? ''
        if (!UUID_PATTERN.test(facilityId)) {
            throw new Error(`${kind} needs --facility, the test clinic's id.`)
        }
        return { kind, facilityId }
    }
    throw new Error('Usage: testClinics.ts create|reset|remove [options] [--write [--confirm-production]]')
}

export function testClinicContact(options: CreateOptions): ContactInput {
    return {
        phone: options.phone,
        email: options.email,
        website: options.website,
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=35.6586,139.7454',
        address: {
            postalCode: '105-0011',
            prefectureEn: 'Tokyo',
            cityEn: 'Minato',
            addressLine1En: '4-2-8 Shibakoen',
            addressLine2En: 'Test clinic, not a real address',
            prefectureJa: '東京都',
            cityJa: '港区',
            addressLine1Ja: '芝公園4-2-8',
            addressLine2Ja: 'テスト用（実在しません）'
        }
    }
}

export type CreateReport = { facilityId: string | null, professionalId: string | null, claimLink: string | null }

async function testCityId(db: Kysely<Database>): Promise<string> {
    const city = await db.selectFrom('cities')
        .select('id')
        .where('slug', '=', TEST_CITY_SLUG)
        .where('lg_code', '=', TEST_CITY_LG_CODE)
        .executeTakeFirst()
    if (city === undefined) {
        throw new Error('The Minato city row is missing, so the test clinic has no city.')
    }
    return city.id
}

export async function createTestClinic(db: Kysely<Database>, options: CreateOptions, write: boolean)
: Promise<CreateReport> {
    const cityId = await testCityId(db)
    if (!write) {
        return { facilityId: null, professionalId: null, claimLink: null }
    }
    const now = new Date().toISOString()

    return db.transaction().execute(async transaction => {
        const facility = await transaction.insertInto('facilities')
            .values({
                code: null,
                name_en: `Find a Doc Test Clinic (${options.label})`,
                name_ja: `Find a Doc テストクリニック（${options.label}）`,
                contact: testClinicContact(options),
                map_latitude: 35.6586,
                map_longitude: 139.7454,
                created_date: now,
                updated_date: now,
                firestore_id: null,
                payment_options: JSON.stringify([{ paymentType: PaymentType.Cash, paymentBrands: [] }]),
                city_id: cityId,
                // A real clinic needs a Google place; this one is marked as made up.
                google_place_id: `test-clinic-${randomUUID()}`,
                source: 'MANUAL',
                verification_status: FacilityVerificationStatus.Confirmed,
                supported_languages: JSON.stringify([Locale.EnUs, Locale.JaJp]),
                hidden_at: now,
                hidden_reason: TEST_HIDDEN_REASON,
                hidden_by: SCRIPT_ACTOR,
                is_test: true
            })
            .returning('id')
            .executeTakeFirstOrThrow()

        const professional = await transaction.insertInto('hps')
            .values({
                names: asJsonb([
                    { firstName: 'Test', lastName: `Doctor (${options.label})`, locale: Locale.EnUs },
                    { firstName: 'テスト', lastName: `医師（${options.label}）`, locale: Locale.JaJp }
                ]),
                degrees: asJsonb([Degree.Md]),
                primary_license: Degree.Md,
                additional_credentials: asJsonb([]),
                license_review: null,
                license_recommendation: null,
                gender: Gender.Unspecified,
                specialties: asJsonb([]),
                spoken_languages: asJsonb([Locale.EnUs, Locale.JaJp]),
                additional_info_for_patients: null,
                email: null,
                created_date: now,
                updated_date: now,
                is_test: true
            })
            .returning('id')
            .executeTakeFirstOrThrow()

        await transaction.insertInto('hps_facilities')
            .values({ hps_id: professional.id, facilities_id: facility.id })
            .execute()

        return {
            facilityId: facility.id,
            professionalId: professional.id,
            claimLink: `https://clinics.findadoc.jp/claim?facility=${facility.id}`
        }
    })
}

async function assertTestClinic(db: Kysely<Database> | Transaction<Database>, facilityId: string): Promise<void> {
    const facility = await db.selectFrom('facilities')
        .select('is_test')
        .where('id', '=', facilityId)
        .executeTakeFirst()
    if (facility === undefined) {
        throw new Error('No clinic has that id.')
    }
    if (!facility.is_test) {
        throw new Error('That clinic is not a test clinic, so it is left alone.')
    }
}

/** The test doctors at a test clinic. A real doctor linked to it by mistake is never touched. */
function testProfessionalIds(db: Kysely<Database> | Transaction<Database>, facilityId: string) {
    return db.selectFrom('hps_facilities')
        .innerJoin('hps', 'hps.id', 'hps_facilities.hps_id')
        .select('hps.id')
        .where('hps_facilities.facilities_id', '=', facilityId)
        .where('hps.is_test', '=', true)
}

export type ResetReport = {
    claims: number
    memberships: number
    verifications: number
    changeRequests: number
    doctorInvites: number
    claimDocumentsLeftInS3: number
}

export async function resetTestClinic(db: Kysely<Database>, facilityId: string, write: boolean): Promise<ResetReport> {
    await assertTestClinic(db, facilityId)

    const plan = async (transaction: Kysely<Database> | Transaction<Database>): Promise<ResetReport> => {
        const doctors = testProfessionalIds(transaction, facilityId)
        const claims = await transaction.selectFrom('listing_claims')
            .select(['id', 'document_object_key'])
            .where('facility_id', '=', facilityId)
            .execute()
        const number = async (query: { executeTakeFirstOrThrow: () => Promise<{ count: string | number | bigint }> })
        : Promise<number> => Number((await query.executeTakeFirstOrThrow()).count)

        return {
            claims: claims.length,
            claimDocumentsLeftInS3: claims.filter(claim => claim.document_object_key !== null).length,
            memberships: await number(transaction.selectFrom('clinic_memberships')
                .select(eb => eb.fn.countAll<string>().as('count')).where('facility_id', '=', facilityId)),
            verifications: await number(transaction.selectFrom('facility_verifications')
                .select(eb => eb.fn.countAll<string>().as('count')).where('facility_id', '=', facilityId)),
            changeRequests: await number(transaction.selectFrom('listing_change_requests')
                .select(eb => eb.fn.countAll<string>().as('count'))
                .where(eb => eb.or([eb('facility_id', '=', facilityId), eb('hps_id', 'in', doctors)]))),
            doctorInvites: await number(transaction.selectFrom('professional_accounts')
                .select(eb => eb.fn.countAll<string>().as('count'))
                .where(eb => eb.or([eb('invited_by_facility_id', '=', facilityId), eb('hps_id', 'in', doctors)])))
        }
    }

    if (!write) {
        return plan(db)
    }

    return db.transaction().execute(async transaction => {
        await assertTestClinic(transaction, facilityId)
        const report = await plan(transaction)
        const doctors = testProfessionalIds(transaction, facilityId)

        await transaction.deleteFrom('facility_verifications').where('facility_id', '=', facilityId).execute()
        await transaction.deleteFrom('listing_claims').where('facility_id', '=', facilityId).execute()
        await transaction.deleteFrom('clinic_memberships').where('facility_id', '=', facilityId).execute()
        await transaction.deleteFrom('listing_change_requests')
            .where(eb => eb.or([eb('facility_id', '=', facilityId), eb('hps_id', 'in', doctors)]))
            .execute()
        await transaction.deleteFrom('professional_accounts')
            .where(eb => eb.or([eb('invited_by_facility_id', '=', facilityId), eb('hps_id', 'in', doctors)]))
            .execute()
        return report
    })
}

export type RemoveReport = ResetReport & { facilities: number, professionals: number }

export async function removeTestClinic(db: Kysely<Database>, facilityId: string, write: boolean): Promise<RemoveReport> {
    const reset = await resetTestClinic(db, facilityId, write)
    const doctors = await testProfessionalIds(db, facilityId).execute()
    if (!write) {
        return { ...reset, facilities: 1, professionals: doctors.length }
    }

    return db.transaction().execute(async transaction => {
        await assertTestClinic(transaction, facilityId)
        const ids = doctors.map(doctor => doctor.id)
        if (ids.length > 0) {
            await transaction.deleteFrom('hps_facilities').where('hps_id', 'in', ids).execute()
            await transaction.deleteFrom('hps').where('id', 'in', ids).where('is_test', '=', true).execute()
        }
        await transaction.deleteFrom('hps_facilities').where('facilities_id', '=', facilityId).execute()
        await transaction.deleteFrom('facilities').where('id', '=', facilityId).where('is_test', '=', true).execute()
        return { ...reset, facilities: 1, professionals: ids.length }
    })
}

export function scriptKysely(): Kysely<Database> {
    return new Kysely<Database>({
        dialect: new PostgresDialect({ pool: new pg.Pool({ ...scriptDatabaseConfig(), max: 1 }) })
    })
}

export async function main(argv: readonly string[] = process.argv): Promise<void> {
    const command = parseCommand(argv)
    const write = argv.includes('--write')
    assertScriptWriteAllowed(write, argv)
    // eslint-disable-next-line no-console -- a CLI report of the target, like the backfills
    console.log(describeScriptTarget(write))
    const db = scriptKysely()

    try {
        const report = command.kind === 'create'
            ? await createTestClinic(db, command.options, write)
            : command.kind === 'reset'
                ? await resetTestClinic(db, command.facilityId, write)
                : await removeTestClinic(db, command.facilityId, write)
        // eslint-disable-next-line no-console -- ids and counts only
        console.log(JSON.stringify(report, null, 2))
        if (!write) {
            // eslint-disable-next-line no-console -- CLI hint for the operator
            console.log('Dry-run only. Re-run with --write to make this change.')
        }
    } finally {
        await db.destroy()
    }
}

const isDirectRun = process.argv[1] !== undefined
    && import.meta.url === pathToFileURL(process.argv[1]).href

if (isDirectRun) {
    main().catch(error => {
        // eslint-disable-next-line no-console -- the message names no row value
        console.error(`testClinics failed: ${error instanceof Error ? error.message : String(error)}`)
        process.exitCode = 1
    })
}
