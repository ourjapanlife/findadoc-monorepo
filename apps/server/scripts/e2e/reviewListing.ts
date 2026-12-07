import { randomInt, randomUUID } from 'node:crypto'
import pg from 'pg'
import { isLocalHost, localDatabaseConfig } from '../../utils/localDatabase.js'

/**
 * Fixtures for the moderation review spec, on the local database only. Each listing is a new
 * online clinic and a new doctor, complete enough to approve, with unique fake names.
 *
 *   create <count>   Adds that many pending listings. Prints [{ submissionId, clinicName, doctorName }].
 *   status <id>      Prints { status, facilityId } for one submission.
 *
 *   node --loader ts-node/esm scripts/e2e/reviewListing.ts create 2
 *   node --loader ts-node/esm scripts/e2e/reviewListing.ts status <submission id>
 */
const [command, argument] = process.argv.slice(2)

const database = localDatabaseConfig()

if (!isLocalHost(database.host)) {
    console.error(`reviewListing only runs against the local database. PGHOST is ${database.host}.`)
    process.exit(1)
}

const client = new pg.Client(database)

type CreatedListing = { submissionId: string | undefined, clinicName: string, doctorName: string }

async function createListing(): Promise<CreatedListing> {
    // Letters only: a name with digits is refused (CONTAINS_INVALID_CHARACTER).
    const tag = [...randomUUID().replaceAll('-', '').slice(0, 8)]
        .map(hex => String.fromCharCode(97 + parseInt(hex, 16)))
        .join('')
    const clinicName = `Review Check ${tag} Clinic`
    const lastName = `Reviewcheck${tag}`
    // A unique Tokyo number, so the duplicate check does not match another fixture.
    const phone = `+813${String(randomInt(10_000_000, 99_999_999))}`
    const draft = {
        names: [
            { locale: 'en_US', firstName: 'Test', lastName },
            { locale: 'ja_JP', firstName: 'テスト', lastName: 'レビュー' }
        ],
        spokenLanguages: ['en_US'],
        degrees: ['MD'],
        specialties: ['INTERNAL_MEDICINE'],
        gender: 'UNKNOWN',
        facilityIds: []
    }
    const facilityPartial = {
        nameEn: clinicName,
        nameJa: `レビュー確認${tag}クリニック`,
        online: true,
        contact: { googleMapsUrl: '', email: '', phone, website: '' },
        healthcareProfessionalIds: []
    }

    const inserted = await client.query<{ id: string }>(
        `INSERT INTO submissions (status, kind, created_date, updated_date,
            healthcare_professional_name, spoken_languages, facility_partial, healthcare_professionals_partial)
         VALUES ('pending', 'listing', now(), now(), $1, $2, $3, $4)
         RETURNING id`,
        [
            `Test ${lastName}`,
            JSON.stringify(['en_US']),
            JSON.stringify(facilityPartial),
            JSON.stringify([draft])
        ]
    )
    return { submissionId: inserted.rows[0]?.id, clinicName, doctorName: `Test ${lastName}` }
}

async function create(count: number): Promise<void> {
    const listings: CreatedListing[] = []
    for (let index = 0; index < count; index++) {
        listings.push(await createListing())
    }
    console.log(JSON.stringify(listings))
}

async function status(id: string): Promise<void> {
    const submission = await client.query<{ status: string, facilities_id: string | null }>(
        'SELECT status, facilities_id FROM submissions WHERE id = $1',
        [id]
    )
    const row = submission.rows[0]
    if (!row) {
        throw new Error('Submission not found.')
    }
    console.log(JSON.stringify({ status: row.status, facilityId: row.facilities_id }))
}

try {
    await client.connect()
    if (command === 'create') {
        await create(Math.max(1, Math.min(5, Number(argument ?? '1') || 1)))
    } else if (command === 'status' && argument) {
        await status(argument)
    } else {
        console.error('Usage: reviewListing.ts create <count> | status <submission id>')
        process.exitCode = 1
    }
} catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
} finally {
    await client.end().catch(() => undefined)
}
