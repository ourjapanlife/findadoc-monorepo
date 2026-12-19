import pg from 'pg'
import { isLocalHost, localDatabaseConfig } from '../../utils/localDatabase.js'
import { seedData } from './data.js'
import { clinicSiteSeeds, SHOWCASE_CLINIC_SITE_ID, SHOWCASE_FACILITY_ID } from './clinicSiteContent.js'
import { SHOWCASE_PAYMENT_SETTINGS, writeShowcaseQr } from './paymentSettings.js'
import type {
    ClinicSiteDoctorInsert,
    ClinicSiteInsert,
    ClinicSiteLanguageInsert,
    ClinicSiteLocaleInsert
} from './schema.js'

const { Client } = pg

async function runSeed() {
    // PGHOST and PGPORT choose the database, as they do for the API. The seed clears tables first,
    // so any host but this machine is refused.
    const database = localDatabaseConfig()

    if (!isLocalHost(database.host)) {
        console.error(`db:seed only runs against the local database. PGHOST is ${database.host}.`)
        process.exitCode = 1
        return
    }

    const client = new Client(database)

    await client.connect()

    try {
        await client.query('BEGIN')
        await client.query('DELETE FROM booking_appointments')
        await client.query('DELETE FROM booking_uploads')
        await client.query('DELETE FROM booking_patient_notices')
        await client.query('DELETE FROM booking_submissions')
        await client.query('DELETE FROM clinic_availability_windows')
        await client.query('DELETE FROM clinic_availability_closures')
        await client.query('DELETE FROM clinic_weekly_hours')
        await client.query('DELETE FROM booking_settings')
        await client.query('DELETE FROM booking_payment_settings')
        await client.query('DELETE FROM booking_sms_verifications')
        await client.query('DELETE FROM booking_sms')
        await client.query('DELETE FROM booking_interpretation')
        await client.query('DELETE FROM clinic_interpreter_hours')
        await client.query('DELETE FROM clinic_interpreters')
        await client.query('DELETE FROM clinic_memberships')
        await client.query('DELETE FROM listing_change_requests')
        await client.query('DELETE FROM professional_accounts')
        await client.query('DELETE FROM facility_verifications')
        await client.query('DELETE FROM listing_claims')
        await client.query('DELETE FROM booking_plans')
        await client.query('DELETE FROM clinic_site_locales')
        await client.query('DELETE FROM clinic_site_doctors')
        await client.query('DELETE FROM clinic_site_languages')
        await client.query('DELETE FROM clinic_sites')
        await client.query('DELETE FROM "Reservation"')
        await client.query('DELETE FROM "ReservationSlot"')
        await client.query('DELETE FROM affiliation_memberships')
        await client.query('DELETE FROM hps_facilities')
        await client.query('DELETE FROM submissions')
        await client.query('DELETE FROM hps')
        await client.query('DELETE FROM facilities')

        for (const facility of seedData.facilities) {
            const cityId = await lookupCityId(client, facility.city_id)

            if (facility.verification_status === 'CONFIRMED' && !cityId) {
                throw new Error(`No local city row for ${facility.city_id?.prefectureEn}/${facility.city_id?.nameEn}`)
            }

            await client.query(
                `INSERT INTO facilities (
                    id, code, name_en, name_ja, contact, map_latitude, map_longitude,
                    created_date, updated_date, firestore_id, payment_options,
                    city_id, google_place_id, source, verification_status,
                    supported_languages, opening_hours, additional_info_en, additional_info_ja,
                    japanese_insurance, care_services
                ) VALUES (
                    $1, $2, $3, $4, $5::jsonb, $6, $7,
                    $8, $9, $10, $11::jsonb,
                    $12, $13, $14, $15,
                    $16::jsonb, $17::jsonb, $18, $19,
                    $20, $21::jsonb
                )`,
                [
                    facility.id,
                    facility.code,
                    facility.name_en,
                    facility.name_ja,
                    JSON.stringify(facility.contact),
                    facility.map_latitude,
                    facility.map_longitude,
                    facility.created_date,
                    facility.updated_date,
                    facility.firestore_id,
                    JSON.stringify(facility.payment_options),
                    cityId,
                    facility.google_place_id,
                    facility.source,
                    facility.verification_status,
                    JSON.stringify(facility.supported_languages),
                    JSON.stringify(facility.opening_hours),
                    facility.additional_info_en,
                    facility.additional_info_ja,
                    facility.japanese_insurance,
                    JSON.stringify(facility.care_services)
                ]
            )
        }

        for (const hp of seedData.hps) {
            await client.query(
                `INSERT INTO hps (
                    id, names, additional_info_for_patients, degrees, primary_license,
                    additional_credentials, license_review, license_recommendation,
                    specialties, spoken_languages, email,
                    created_date, updated_date, firestore_id, name_review, gender
                ) VALUES (
                    $1, $2::jsonb, $3, $4::jsonb, $5,
                    $6::jsonb, $7, $8,
                    $9::jsonb, $10::jsonb, $11,
                    $12, $13, $14, $15, $16
                )`,
                [
                    hp.id,
                    JSON.stringify(hp.names),
                    hp.additional_info_for_patients,
                    JSON.stringify(hp.degrees),
                    hp.primary_license,
                    JSON.stringify(hp.additional_credentials),
                    hp.license_review,
                    hp.license_recommendation,
                    JSON.stringify(hp.specialties),
                    JSON.stringify(hp.spoken_languages),
                    hp.email,
                    hp.created_date,
                    hp.updated_date,
                    hp.firestore_id,
                    hp.name_review,
                    hp.gender
                ]
            )
        }

        for (const relation of seedData.hps_facilities) {
            await client.query(
                'INSERT INTO hps_facilities (hps_id, facilities_id) VALUES ($1, $2)',
                [relation.hps_id, relation.facilities_id]
            )
        }

        for (const submission of seedData.submissions) {
            await client.query(
                `INSERT INTO submissions (
                    id, status, created_date, updated_date, hps_id, facilities_id,
                    google_maps_url, healthcare_professional_name, spoken_languages,
                    notes, facility_partial, healthcare_professionals_partial, firestore_id,
                    retain_until, kind, correction_reasons, correction_changes, reporter_relation
                ) VALUES (
                    $1, $2, $3, $4, $5, $6,
                    $7, $8, $9::jsonb,
                    $10, $11::jsonb, $12::jsonb, $13,
                    $14, $15, $16, $17::jsonb, $18
                )`,
                [
                    submission.id,
                    submission.status,
                    submission.created_date,
                    submission.updated_date,
                    submission.hps_id,
                    submission.facilities_id,
                    submission.google_maps_url,
                    submission.healthcare_professional_name,
                    JSON.stringify(submission.spoken_languages),
                    submission.notes,
                    JSON.stringify(submission.facility_partial),
                    JSON.stringify(submission.healthcare_professionals_partial),
                    submission.firestore_id,
                    submission.retain_until,
                    submission.kind ?? 'listing',
                    submission.correction_reasons ?? null,
                    submission.correction_changes ? JSON.stringify(submission.correction_changes) : null,
                    submission.reporter_relation ?? null
                ]
            )
        }

        const seededAt = new Date().toISOString()
        for (const site of clinicSiteSeeds) {
            const siteRow: ClinicSiteInsert = {
                id: site.id,
                facility_id: site.facility_id,
                slug: site.slug,
                status: site.status,
                share_image_path: site.share_image_path,
                hero_path: site.hero_path,
                theme: JSON.stringify(site.theme),
                created_date: seededAt,
                updated_date: seededAt
            }
            await client.query(
                `INSERT INTO clinic_sites (
                    id, facility_id, slug, status, share_image_path, hero_path, theme,
                    created_date, updated_date
                ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)`,
                [
                    siteRow.id,
                    siteRow.facility_id,
                    siteRow.slug,
                    siteRow.status,
                    siteRow.share_image_path,
                    siteRow.hero_path,
                    siteRow.theme,
                    siteRow.created_date,
                    siteRow.updated_date
                ]
            )

            for (const [index, language] of site.languages.entries()) {
                const languageRow: ClinicSiteLanguageInsert = {
                    clinic_site_id: site.id,
                    sort_order: index,
                    code: language.code,
                    native_name: language.native,
                    bcp47: language.bcp47
                }
                await client.query(
                    `INSERT INTO clinic_site_languages (
                        clinic_site_id, sort_order, code, native_name, bcp47
                    ) VALUES ($1, $2, $3, $4, $5)`,
                    [
                        languageRow.clinic_site_id,
                        languageRow.sort_order,
                        languageRow.code,
                        languageRow.native_name,
                        languageRow.bcp47
                    ]
                )
            }

            for (const [index, doctor] of site.doctors.entries()) {
                const doctorRow: ClinicSiteDoctorInsert = {
                    clinic_site_id: site.id,
                    sort_order: index,
                    name_ja: doctor.nameJa,
                    name_en: doctor.nameEn,
                    image_path: doctor.image,
                    object_position: doctor.position,
                    hp_id: null
                }
                await client.query(
                    `INSERT INTO clinic_site_doctors (
                        clinic_site_id, sort_order, name_ja, name_en, image_path, object_position, hp_id
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                    [
                        doctorRow.clinic_site_id,
                        doctorRow.sort_order,
                        doctorRow.name_ja,
                        doctorRow.name_en,
                        doctorRow.image_path,
                        doctorRow.object_position,
                        doctorRow.hp_id
                    ]
                )
            }

            for (const [locale, copy] of Object.entries(site.copy)) {
                const localeRow: ClinicSiteLocaleInsert = {
                    clinic_site_id: site.id,
                    locale,
                    name: copy.name,
                    description: copy.description,
                    document: JSON.stringify(copy)
                }
                await client.query(
                    `INSERT INTO clinic_site_locales (
                        clinic_site_id, locale, name, description, document
                    ) VALUES ($1, $2, $3, $4, $5::jsonb)`,
                    [
                        localeRow.clinic_site_id,
                        localeRow.locale,
                        localeRow.name,
                        localeRow.description,
                        localeRow.document
                    ]
                )
            }
        }

        await client.query(
            `INSERT INTO booking_settings (
                facility_id, clinic_site_id, form_definition_ids, allowed_durations
            ) VALUES ($1, $2, ARRAY['showcase-intake-v1', 'findadoc-intake-v1'], ARRAY[15, 30, 45, 60])`,
            [SHOWCASE_FACILITY_ID, SHOWCASE_CLINIC_SITE_ID]
        )

        // The showcase takes bookings, and an admin set it up, so its owner also edits the listing.
        await client.query(
            `INSERT INTO booking_plans (facility_id, source) VALUES ($1, 'admin')`,
            [SHOWCASE_FACILITY_ID]
        )
        await client.query(
            `INSERT INTO facility_verifications (facility_id, source) VALUES ($1, 'admin')`,
            [SHOWCASE_FACILITY_ID]
        )

        // Fake payment settings, so the online-consult form sends the pending-payment email
        // with a card link, a bank block, and a placeholder PayPay QR (online consult v2 §3.3).
        const payment = SHOWCASE_PAYMENT_SETTINGS
        await client.query(
            `INSERT INTO booking_payment_settings (
                facility_id, card_mode, card_url, bank_name, bank_branch, bank_account_type,
                bank_account_number, bank_account_holder, paypay_qr_object_key, fee_jpy
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [
                payment.facility_id,
                payment.card_mode,
                payment.card_url,
                payment.bank_name,
                payment.bank_branch,
                payment.bank_account_type,
                payment.bank_account_number,
                payment.bank_account_holder,
                payment.paypay_qr_object_key,
                payment.fee_jpy
            ]
        )
        await writeShowcaseQr()

        // The showcase clinic is the interpretation pilot, as on production:
        // one interpreter for every language at every open time.
        await client.query(
            `INSERT INTO booking_interpretation (facility_id, source) VALUES ($1, 'pilot')`,
            [SHOWCASE_FACILITY_ID]
        )
        await client.query(
            `INSERT INTO clinic_interpreters (facility_id, label, languages, capacity)
            VALUES ($1, 'Interpretation', NULL, NULL)`,
            [SHOWCASE_FACILITY_ID]
        )

        // The showcase Book button needs open times: weekly hours, Monday to Friday, in JST.
        for (let weekday = 1; weekday <= 5; weekday++) {
            for (const [startHour, endHour] of SHOWCASE_HOURS_JST) {
                await client.query(
                    `INSERT INTO clinic_weekly_hours (
                        facility_id, weekday, start_minute, end_minute, created_by
                    ) VALUES ($1, $2, $3, $4, 'seed')`,
                    [SHOWCASE_FACILITY_ID, weekday, startHour * 60, endHour * 60]
                )
            }
        }

        await client.query('COMMIT')

        const count = await client.query(`
            SELECT
                (SELECT COUNT(*) FROM facilities) AS facilities,
                (SELECT COUNT(*) FROM hps) AS hps,
                (SELECT COUNT(*) FROM submissions) AS submissions,
                (SELECT COUNT(*) FROM clinic_sites) AS clinic_sites
        `)
        const row = count.rows[0]
        console.log(`Seeded ${row.facilities} facilities, ${row.hps} healthcare professionals, ${row.submissions} submissions, and ${row.clinic_sites} clinic sites`)
    } catch (error) {
        await client.query('ROLLBACK')
        console.error('Error seeding database:', error)
        process.exitCode = 1
    } finally {
        await client.end()
    }
}

const SHOWCASE_HOURS_JST = [[9, 12], [13, 17]] as const

async function lookupCityId(
    client: pg.Client,
    city: { prefectureEn: string, nameEn: string } | null
): Promise<string | null> {
    if (!city) {
        return null
    }

    const result = await client.query(
        `SELECT cities.id
         FROM cities
         JOIN prefectures ON prefectures.id = cities.prefecture_id
         WHERE prefectures.name_en = $1 AND cities.name_en = $2`,
        [city.prefectureEn, city.nameEn]
    )

    return result.rows[0]?.id ?? null
}

runSeed()
