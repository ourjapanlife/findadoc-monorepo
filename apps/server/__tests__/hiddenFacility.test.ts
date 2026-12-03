import { afterAll, describe, expect, it } from 'vitest'
import { ArchiveFilter } from '@findadoc/graphql'
import { sql } from 'kysely'
import { db } from '../src/kyselyClient.js'
import type { BookingAccess } from '../src/booking/access.js'
import { DEFAULT_BOOKING_FORM_ID } from '../src/booking/formDefinitions.js'
import { resolvePublicBookingTarget } from '../src/booking/target.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { generateRandomCreateHealthcareProfessionalInput } from '../src/fakeData/fakeHealthcareProfessionals.js'
import { featureIdToPlaceId } from '../src/places/mapsLink.js'
import { ErrorCode } from '../src/result.js'
import * as archiveService from '../src/services/archiveService.js'
import * as clinicAccessService from '../src/services/clinicAccessService.js'
import * as facilityService from '../src/services/facilityService.js'
import * as facilityVisibilityService from '../src/services/facilityVisibilityService.js'
import * as healthcareProfessionalService from '../src/services/healthcareProfessionalService.js'
import { removeTestFacility } from './fixtures/removeTestFacility.js'

const MODERATOR = 'test|moderator'

const facilityIds: string[] = []
const professionalIds: string[] = []

async function createFacility(): Promise<string> {
    const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), MODERATOR)
    expect(created.hasErrors).toBe(false)
    facilityIds.push(created.data.id)
    return created.data.id
}

async function createProfessional(facilityId: string): Promise<string> {
    const created = await healthcareProfessionalService.createHealthcareProfessional(
        generateRandomCreateHealthcareProfessionalInput({ facilityIds: [facilityId] }),
        MODERATOR
    )
    expect(created.hasErrors).toBe(false)
    professionalIds.push(created.data.id)
    return created.data.id
}

async function hide(facilityId: string, reason = 'Testing booking before launch') {
    const hidden = await facilityVisibilityService.hideFacility(facilityId, reason, MODERATOR)
    expect(hidden.hasErrors).toBe(false)
    return hidden
}

afterAll(async () => {
    if (professionalIds.length > 0) {
        await db.deleteFrom('hps_facilities').where('hps_id', 'in', professionalIds).execute()
        await db.deleteFrom('hps').where('id', 'in', professionalIds).execute()
    }
    for (const facilityId of facilityIds) {
        await db.deleteFrom('booking_settings').where('facility_id', '=', facilityId).execute()
        await removeTestFacility(facilityId)
    }
})

describe('hideFacility', () => {
    it('stores the trimmed reason and the moderator, and writes an audit log', async () => {
        const facilityId = await createFacility()

        const hidden = await hide(facilityId, '  Clinic is testing booking  ')

        expect(hidden.data.hiddenAt).toBeTruthy()
        expect(hidden.data.hiddenReason).toBe('Clinic is testing booking')
        expect(hidden.data.archivedAt).toBeNull()
        const stored = await db.selectFrom('facilities')
            .select(['hidden_reason', 'hidden_by'])
            .where('id', '=', facilityId)
            .executeTakeFirst()
        expect(stored).toEqual({ hidden_reason: 'Clinic is testing booking', hidden_by: MODERATOR })
        const audit = await db.selectFrom('audit_logs')
            .select('new_value')
            .where('object_type', '=', 'Facility')
            .where(sql<string>`new_value->>'id'`, '=', facilityId)
            .orderBy('updated_date', 'desc')
            .executeTakeFirst()
        expect(JSON.stringify(audit?.new_value)).toContain('Clinic is testing booking')
    })

    it('refuses a blank reason, a second hide, an unhide of a listed facility, and a missing facility', async () => {
        const facilityId = await createFacility()

        const blank = await facilityVisibilityService.hideFacility(facilityId, ' ', MODERATOR)
        expect(blank.errors).toEqual([{ field: 'reason', errorCode: ErrorCode.REQUIRED, httpStatus: 400 }])

        const notHidden = await facilityVisibilityService.unhideFacility(facilityId, MODERATOR)
        expect(notHidden.errors?.[0]?.errorCode).toBe(ErrorCode.NOT_HIDDEN)

        await hide(facilityId)
        const again = await facilityVisibilityService.hideFacility(facilityId, 'Testing', MODERATOR)
        expect(again.errors?.[0]).toMatchObject({ field: 'hideFacility', errorCode: ErrorCode.ALREADY_HIDDEN })

        const missing = await facilityVisibilityService.hideFacility(
            '00000000-0000-4000-8000-000000000000', 'Testing', MODERATOR
        )
        expect(missing.errors?.[0]?.errorCode).toBe(ErrorCode.NOT_FOUND)
    })

    it('unhides, clears the reason, and lists the facility again', async () => {
        const facilityId = await createFacility()
        await hide(facilityId)

        const listed = await facilityVisibilityService.unhideFacility(facilityId, MODERATOR)

        expect(listed.hasErrors).toBe(false)
        expect(listed.data.hiddenAt).toBeNull()
        expect(listed.data.hiddenReason).toBeNull()
        expect((await facilityService.getFacilityById(facilityId)).hasErrors).toBe(false)
        expect((await facilityService.searchFacilities({ query: facilityId })).data.map(row => row.id))
            .toEqual([facilityId])
    })

    it('is enforced by the database: hidden needs a reason, listed has none', async () => {
        const facilityId = await createFacility()

        await expect(db.updateTable('facilities')
            .set({ hidden_at: new Date().toISOString(), hidden_by: MODERATOR })
            .where('id', '=', facilityId)
            .execute()).rejects.toThrow(/facilities_hidden_reason/)
        await expect(db.updateTable('facilities')
            .set({ hidden_reason: 'Testing' })
            .where('id', '=', facilityId)
            .execute()).rejects.toThrow(/facilities_hidden_reason/)
    })
})

describe('hidden and archived', () => {
    it('refuses to hide an archived facility', async () => {
        const facilityId = await createFacility()
        expect((await archiveService.archiveFacility(facilityId, 'Closed', MODERATOR)).hasErrors).toBe(false)

        const hidden = await facilityVisibilityService.hideFacility(facilityId, 'Testing', MODERATOR)

        expect(hidden.errors?.[0]).toMatchObject({ field: 'hideFacility', errorCode: ErrorCode.ALREADY_ARCHIVED })
    })

    it('refuses to archive a hidden facility until it is unhidden', async () => {
        const facilityId = await createFacility()
        await hide(facilityId)

        const archived = await archiveService.archiveFacility(facilityId, 'Closed', MODERATOR)
        expect(archived.errors?.[0]).toMatchObject({ field: 'archiveFacility', errorCode: ErrorCode.FACILITY_HIDDEN })

        expect((await facilityVisibilityService.unhideFacility(facilityId, MODERATOR)).hasErrors).toBe(false)
        expect((await archiveService.archiveFacility(facilityId, 'Closed', MODERATOR)).hasErrors).toBe(false)
    })

    it('is enforced by the database', async () => {
        const facilityId = await createFacility()
        await hide(facilityId)

        await expect(db.updateTable('facilities')
            .set({ archived_at: new Date().toISOString(), archived_reason: 'Closed', archived_by: MODERATOR })
            .where('id', '=', facilityId)
            .execute()).rejects.toThrow(/facilities_archived_or_hidden/)
    })
})

describe('hidden facilities in reads', () => {
    it('are left out of public reads and shown to moderators', async () => {
        const facilityId = await createFacility()
        await hide(facilityId)

        const byId = await facilityService.getFacilityById(facilityId)
        expect(byId.errors?.[0]?.errorCode).toBe(ErrorCode.NOT_FOUND)
        expect((await facilityService.getFacilityById(facilityId, { includeArchived: true })).data.id)
            .toBe(facilityId)

        expect((await facilityService.searchFacilities({ query: facilityId })).data).toEqual([])
        expect((await facilityService.countFacilities({ query: facilityId })).data).toBe(0)
        // A hidden facility is not archived, so ARCHIVED alone does not bring it back to the public.
        expect((await facilityService.searchFacilities({ query: facilityId, archive: ArchiveFilter.All })).data)
            .toEqual([])

        const moderator = { includeHidden: true }
        const moderatorList = await facilityService.searchFacilities({ query: facilityId }, 100, moderator)
        expect(moderatorList.data.map(row => row.id)).toEqual([facilityId])
        expect((await facilityService.countFacilities({ query: facilityId }, moderator)).data).toBe(1)
    })

    it('leave a doctor page without a link to the hidden clinic', async () => {
        const facilityId = await createFacility()
        const professionalId = await createProfessional(facilityId)
        await hide(facilityId)

        expect((await healthcareProfessionalService.facilityIdsByHpIds([professionalId])).get(professionalId))
            .toBeUndefined()
        expect((await healthcareProfessionalService.facilityIdsByHpIds([professionalId], { includeArchived: true }))
            .get(professionalId)).toEqual([facilityId])
    })

    it('are not found by their place id or Maps link in public', async () => {
        const facilityId = await createFacility()
        const suffix = Date.now().toString(36)
        const featureId = `0x6019${suffix.padStart(10, '0').slice(-10)}:0x1`
        const placeId = featureIdToPlaceId(...featureId.split(':') as [string, string])
        const name = `Hidden Maps Test Clinic ${suffix}`
        await db.updateTable('facilities')
            .set({ name_en: name, google_place_id: placeId, map_latitude: 33.1, map_longitude: 131.1 })
            .where('id', '=', facilityId)
            .execute()
        await hide(facilityId)
        const linkName = name.replaceAll(' ', '+')
        const url = `https://www.google.com/maps/place/${linkName}/@33.1,131.1,17z/data=!3m1!4b1!4m6!3m5!1s${featureId}`

        expect((await facilityService.getFacilityByGooglePlaceId(placeId)).data).toBeNull()
        expect((await facilityService.getFacilityByGooglePlaceId(placeId, { includeArchived: true })).data?.id)
            .toBe(facilityId)
        expect((await facilityService.getFacilityMatchingMapsUrl(url)).data).toBeNull()
        expect((await facilityService.getFacilityMatchingMapsUrl(url, { includeArchived: true })).data?.id)
            .toBe(facilityId)
    })

    it('still take patient bookings, unlike archived ones', async () => {
        const facilityId = await createFacility()
        const owner: BookingAccess = { isAdmin: false, memberships: new Map([[facilityId, 'owner']]) }
        const settings = await clinicAccessService.updateBookingSettings({
            facilityId,
            allowedDurations: [30],
            formDefinitionIds: [DEFAULT_BOOKING_FORM_ID]
        }, owner)
        expect(settings.hasErrors).toBe(false)

        await hide(facilityId)

        const target = await resolvePublicBookingTarget(facilityId)
        expect(target?.facilityId).toBe(facilityId)
        expect(target?.bookingEnabled).toBe(true)
    })
})
