import { afterAll, describe, expect, it } from 'vitest'
import { faker, fakerJA } from '@faker-js/faker'
import { ActionType, ObjectType, SchemaVersion } from '@findadoc/graphql'
import { sql } from 'kysely'
import { db } from '../src/kyselyClient.js'
import type { BookingAccess } from '../src/booking/access.js'
import { DEFAULT_BOOKING_FORM_ID } from '../src/booking/formDefinitions.js'
import { ensureBookingPlan } from '../src/listing/bookingPlans.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { generateRandomCreateHealthcareProfessionalInput } from '../src/fakeData/fakeHealthcareProfessionals.js'
import { generateRandomCreateSubmissionInput } from '../src/fakeData/fakeSubmissions.js'
import { ErrorCode } from '../src/result.js'
import * as availabilityService from '../src/services/availabilityService.js'
import * as bookingService from '../src/services/bookingService.js'
import * as clinicAccessService from '../src/services/clinicAccessService.js'
import * as facilityService from '../src/services/facilityService.js'
import * as healthcareProfessionalService from '../src/services/healthcareProfessionalService.js'
import { deleteHealthcareProfessional } from '../src/services/professionalDeletionService.js'
import * as submissionService from '../src/services/submissionService.js'
import { fakePatient, patientAnswers } from './fixtures/fakePatient.js'
import { removeTestFacility } from './fixtures/removeTestFacility.js'

const ADMIN = 'test|admin'

const facilityIds: string[] = []
const bookedFacilityIds: string[] = []

async function createFacility(): Promise<string> {
    const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), ADMIN)
    expect(created.hasErrors).toBe(false)
    facilityIds.push(created.data.id)
    return created.data.id
}

async function createProfessional(facilityId: string): Promise<string> {
    const created = await healthcareProfessionalService.createHealthcareProfessional(
        generateRandomCreateHealthcareProfessionalInput({ facilityIds: [facilityId] }),
        ADMIN
    )
    expect(created.hasErrors).toBe(false)
    return created.data.id
}

/** A submission that names the professional, as approval leaves it. */
async function createLinkedSubmission(professionalId: string): Promise<string> {
    const created = await submissionService.createSubmission(generateRandomCreateSubmissionInput(), ADMIN)
    expect(created.hasErrors).toBe(false)
    await db.updateTable('submissions').set({ hps_id: professionalId }).where('id', '=', created.data.id).execute()
    return created.data.id
}

async function auditValuesFor(objectType: ObjectType, id: string): Promise<string[]> {
    const rows = await db.selectFrom('audit_logs')
        .select(['old_value', 'new_value'])
        .where('object_type', '=', objectType)
        .where(eb => eb.or([
            eb(sql`old_value::text`, 'like', `%${id}%`),
            eb(sql`new_value::text`, 'like', `%${id}%`)
        ]))
        .execute()

    return rows.flatMap(row => [row.old_value, row.new_value]).filter((value): value is string => value !== null)
        .map(value => (typeof value === 'string' ? value : JSON.stringify(value)))
}

afterAll(async () => {
    for (const facilityId of bookedFacilityIds) {
        await db.deleteFrom('booking_appointments').where('facility_id', '=', facilityId).execute()
        await db.deleteFrom('booking_submissions').where('facility_id', '=', facilityId).execute()
    }
    for (const facilityId of facilityIds) {
        await removeTestFacility(facilityId)
    }
})

describe('deleteHealthcareProfessional', () => {
    it('refuses an id that is not a uuid, and one that does not exist', async () => {
        const invalid = await deleteHealthcareProfessional('not-a-uuid', ADMIN)
        expect(invalid.errors?.[0]?.errorCode).toBe(ErrorCode.INVALID_ID)

        const missing = await deleteHealthcareProfessional(faker.string.uuid(), ADMIN)
        expect(missing.errors?.[0]).toMatchObject({ errorCode: ErrorCode.NOT_FOUND, httpStatus: 404 })
    })

    it('removes the professional, their links and submissions, and keeps the clinic', async () => {
        const facilityId = await createFacility()
        const professionalId = await createProfessional(facilityId)
        const submissionId = await createLinkedSubmission(professionalId)

        const deleted = await deleteHealthcareProfessional(professionalId, ADMIN)

        expect(deleted).toEqual({ data: { isSuccessful: true }, hasErrors: false })
        expect(await db.selectFrom('hps').select('id').where('id', '=', professionalId).executeTakeFirst())
            .toBeUndefined()
        expect(await db.selectFrom('hps_facilities').select('hps_id').where('hps_id', '=', professionalId).execute())
            .toEqual([])
        expect(await db.selectFrom('submissions').select('id').where('id', '=', submissionId).executeTakeFirst())
            .toBeUndefined()
        expect(await db.selectFrom('facilities').select('id').where('id', '=', facilityId).executeTakeFirst())
            .toEqual({ id: facilityId })

        // Moderators no longer find it, archived or not.
        const read = await healthcareProfessionalService.getHealthcareProfessionalById(professionalId, {
            includeArchived: true
        })
        expect(read.errors?.[0]?.errorCode).toBe(ErrorCode.NOT_FOUND)
    })

    it('leaves no name in the audit log, and records who deleted which id', async () => {
        const facilityId = await createFacility()
        const input = generateRandomCreateHealthcareProfessionalInput({ facilityIds: [facilityId] })
        const created = await healthcareProfessionalService.createHealthcareProfessional(input, ADMIN)
        expect(created.hasErrors).toBe(false)
        const professionalId = created.data.id
        const submissionId = await createLinkedSubmission(professionalId)
        const names = input.names.flatMap(name => [name.firstName, name.lastName])
        // An earlier edit's audit row, as the update service writes it.
        await db.insertInto('audit_logs').values({
            action_type: ActionType.Update,
            object_type: ObjectType.HealthcareProfessional,
            schema_version: SchemaVersion.V1,
            old_value: JSON.stringify({ id: professionalId, names: input.names }),
            new_value: JSON.stringify({ id: professionalId, names: input.names }),
            updated_by: ADMIN
        }).execute()

        await deleteHealthcareProfessional(professionalId, ADMIN)

        const values = [
            ...await auditValuesFor(ObjectType.HealthcareProfessional, professionalId),
            ...await auditValuesFor(ObjectType.Submission, submissionId)
        ]
        expect(values.length).toBeGreaterThan(0)
        for (const value of values) {
            for (const name of names) {
                expect(value).not.toContain(name)
            }
        }
        const deletion = await db.selectFrom('audit_logs')
            .select(['updated_by', 'old_value'])
            .where('object_type', '=', ObjectType.HealthcareProfessional)
            .where('action_type', '=', ActionType.Delete)
            .where(sql`old_value::text`, 'like', `%${professionalId}%`)
            .executeTakeFirst()
        expect(deletion?.updated_by).toBe(ADMIN)
    })

    it('removes the name from the clinic site doctor list', async () => {
        const facilityId = await createFacility()
        const professionalId = await createProfessional(facilityId)
        const site = await db.insertInto('clinic_sites')
            .values({
                facility_id: facilityId,
                slug: `delete-doctor-${faker.string.alphanumeric({ length: 10, casing: 'lower' })}`,
                status: 'preview',
                share_image_path: '/clinic-landings/delete-test/hero.jpg',
                hero_path: '/clinic-landings/delete-test/hero.jpg',
                theme: JSON.stringify({})
            })
            .returning('id')
            .executeTakeFirstOrThrow()
        const doctor = (sortOrder: number, hpId: string | null) => ({
            clinic_site_id: site.id,
            sort_order: sortOrder,
            image_path: '/d.jpg',
            object_position: 'center',
            name_ja: fakerJA.person.fullName(),
            name_en: faker.person.fullName(),
            hp_id: hpId
        })
        const unlinked = doctor(1, null)
        await db.insertInto('clinic_site_doctors').values([doctor(0, professionalId), unlinked]).execute()

        try {
            await deleteHealthcareProfessional(professionalId, ADMIN)

            const rows = await db.selectFrom('clinic_site_doctors').select('name_en')
                .where('clinic_site_id', '=', site.id).execute()
            expect(rows).toEqual([{ name_en: unlinked.name_en }])
        } finally {
            await db.deleteFrom('clinic_site_doctors').where('clinic_site_id', '=', site.id).execute()
            await db.deleteFrom('clinic_sites').where('id', '=', site.id).execute()
        }
    })

    it('refuses a professional with an upcoming appointment, and deletes once it is answered', async () => {
        const day = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
        day.setUTCHours(2, 0, 0, 0)
        const iso = (minutes: number) => new Date(day.getTime() + minutes * 60 * 1000).toISOString()
        const facilityId = await createFacility()
        bookedFacilityIds.push(facilityId)
        const professionalId = await createProfessional(facilityId)
        const owner: BookingAccess = { isAdmin: false, memberships: new Map([[facilityId, 'owner']]) }
        await ensureBookingPlan(facilityId, null)
        await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [30],
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID]
        }, owner)
        const window = await availabilityService.createClinicAvailabilityWindow(
            { clinicSiteId: facilityId, startsAt: iso(0), endsAt: iso(30) },
            'test|staff',
            owner
        )
        expect(window.hasErrors).toBe(false)
        const booked = await bookingService.submitBooking({
            clinicSiteId: facilityId,
            formDefinitionId: DEFAULT_BOOKING_FORM_ID,
            formVersion: 1,
            locale: 'en-US',
            answers: patientAnswers(fakePatient()),
            startsAt: iso(0),
            durationMinutes: 30,
            confirmedInJapan: true,
            healthDataConsent: true
        })
        expect(booked.hasErrors).toBe(false)
        await db.updateTable('booking_appointments').set({ practitioner_id: professionalId })
            .where('facility_id', '=', facilityId).execute()

        const refused = await deleteHealthcareProfessional(professionalId, ADMIN)

        expect(refused.errors).toEqual([{
            field: 'deleteHealthcareProfessional',
            errorCode: ErrorCode.PROFESSIONAL_HAS_UPCOMING_BOOKINGS,
            httpStatus: 409,
            count: 1
        }])
        expect(await db.selectFrom('hps').select('id').where('id', '=', professionalId).executeTakeFirst())
            .toEqual({ id: professionalId })

        await db.updateTable('booking_appointments').set({ status: 'declined' })
            .where('facility_id', '=', facilityId).execute()
        const deleted = await deleteHealthcareProfessional(professionalId, ADMIN)

        expect(deleted.hasErrors).toBe(false)
        // The booking stays, without the practitioner.
        const appointments = await db.selectFrom('booking_appointments').select('practitioner_id')
            .where('facility_id', '=', facilityId).execute()
        expect(appointments).toEqual([{ practitioner_id: null }])
    })
})
