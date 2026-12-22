import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { isLocalHost, localDatabaseConfig } from '../../utils/localDatabase.js'

/**
 * Fixtures for the moderation approve spec, on the local database only.
 *
 *   create   Adds a pending listing linked to an existing clinic and an existing professional,
 *            as a moderator's picks are saved. Prints { submissionId, facilityId, professionalId,
 *            draftLastName } as JSON.
 *   check    Prints what approval left: { status, facilityId, professionalId, linked,
 *            draftProfessionals } for the submission id and draft last name given.
 *
 *   node --loader ts-node/esm scripts/e2e/linkedListing.ts create
 *   node --loader ts-node/esm scripts/e2e/linkedListing.ts check <submission id> <draft last name>
 */
const [command, submissionId, draftLastName] = process.argv.slice(2)

const database = localDatabaseConfig()

if (!isLocalHost(database.host)) {
    console.error(`linkedListing only runs against the local database. PGHOST is ${database.host}.`)
    process.exit(1)
}

const client = new pg.Client(database)

async function create(): Promise<void> {
    const facility = await client.query<{ id: string }>(
        `SELECT id FROM facilities
         WHERE archived_at IS NULL AND hidden_at IS NULL AND online = false
         ORDER BY created_date, id LIMIT 1`
    )
    const professional = await client.query<{ id: string }>(
        'SELECT id FROM hps WHERE archived_at IS NULL ORDER BY created_date, id LIMIT 1'
    )
    const facilityId = facility.rows[0]?.id
    const professionalId = professional.rows[0]?.id

    if (!facilityId || !professionalId) {
        throw new Error('The local seed has no active facility or professional.')
    }

    // A unique draft name, so the check can tell whether approval created this professional.
    // Letters only: a name with digits is refused (CONTAINS_INVALID_CHARACTER).
    const suffix = [...randomUUID().replaceAll('-', '').slice(0, 8)]
        .map(hex => String.fromCharCode(97 + parseInt(hex, 16)))
        .join('')
    const lastName = `Linkcheck${suffix}`
    const draft = {
        names: [
            { locale: 'en_US', firstName: 'Test', lastName },
            { locale: 'ja_JP', firstName: 'テスト', lastName: 'リンク' }
        ],
        spokenLanguages: ['en_US'],
        degrees: ['MD'],
        specialties: ['INTERNAL_MEDICINE'],
        gender: 'UNKNOWN',
        facilityIds: [facilityId]
    }
    const facilityPartial = {
        nameEn: '',
        nameJa: '',
        contact: { googleMapsUrl: '', email: '', phone: '', website: '' },
        healthcareProfessionalIds: [professionalId]
    }

    const inserted = await client.query<{ id: string }>(
        `INSERT INTO submissions (status, kind, created_date, updated_date, facilities_id,
            healthcare_professional_name, spoken_languages, facility_partial, healthcare_professionals_partial)
         VALUES ('pending', 'listing', now(), now(), $1, $2, $3, $4, $5)
         RETURNING id`,
        [
            facilityId,
            `Test ${lastName}`,
            JSON.stringify(['en_US']),
            JSON.stringify(facilityPartial),
            JSON.stringify([draft])
        ]
    )

    console.log(JSON.stringify({
        submissionId: inserted.rows[0]?.id,
        facilityId,
        professionalId,
        draftLastName: lastName
    }))
}

async function check(id: string, lastName: string): Promise<void> {
    const submission = await client.query<{ status: string, facilities_id: string | null, hps_id: string | null }>(
        'SELECT status, facilities_id, hps_id FROM submissions WHERE id = $1',
        [id]
    )
    const row = submission.rows[0]
    if (!row) {
        throw new Error('Submission not found.')
    }

    const linked = row.hps_id !== null && row.facilities_id !== null
        ? await client.query(
            'SELECT 1 FROM hps_facilities WHERE hps_id = $1 AND facilities_id = $2',
            [row.hps_id, row.facilities_id]
        )
        : { rowCount: 0 }
    const drafts = await client.query<{ count: string }>(
        `SELECT count(*) AS count FROM hps
         WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(names) name WHERE name->>'lastName' = $1)`,
        [lastName]
    )

    console.log(JSON.stringify({
        status: row.status,
        facilityId: row.facilities_id,
        professionalId: row.hps_id,
        linked: (linked.rowCount ?? 0) > 0,
        draftProfessionals: Number(drafts.rows[0]?.count ?? 0)
    }))
}

try {
    await client.connect()
    if (command === 'create') {
        await create()
    } else if (command === 'check' && submissionId && draftLastName) {
        await check(submissionId, draftLastName)
    } else {
        console.error('Usage: linkedListing.ts create | check <submission id> <draft last name>')
        process.exitCode = 1
    }
} catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
} finally {
    await client.end().catch(() => undefined)
}
