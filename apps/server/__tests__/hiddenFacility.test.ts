import { afterAll, describe, expect, it } from 'vitest'
import { ensureBookingPlan } from '../src/listing/bookingPlans.js'
import { faker } from '@faker-js/faker'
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
import { fakeMapsFeatureId, mapsPlaceUrl, uniqueClinicName } from './fixtures/fakeMaps.js'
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

/** A reason the test does not check. */
const reason = () => faker.lorem.sentence()

async function hide(facilityId: string, hiddenReason = reason()) {
    const hidden = await facilityVisibilityService.hideFacility(facilityId, hiddenReason, MODERATOR)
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

        const hiddenReason = reason()

        const hidden = await hide(facilityId, `  ${hiddenReason}  `)

        expect(hidden.data.hiddenAt).toBeTruthy()
        expect(hidden.data.hiddenReason).toBe(hiddenReason)
        expect(hidden.data.archivedAt).toBeNull()
        const stored = await db.selectFrom('facilities')
            .select(['hidden_reason', 'hidden_by'])
            .where('id', '=', facilityId)
            .executeTakeFirst()
        expect(stored).toEqual({ hidden_reason: hiddenReason, hidden_by: MODERATOR })
        const audit = await db.selectFrom('audit_logs')
            .select('new_value')
            .where('object_type', '=', 'Facility')
            .where(sql<string>`new_value->>'id'`, '=', facilityId)
            .orderBy('updated_date', 'desc')
            .executeTakeFirst()
        expect(JSON.stringify(audit?.new_value)).toContain(hiddenReason)
    })

    it('refuses a blank reason, a second hide, an unhide of a listed facility, and a missing facility', async () => {
        const facilityId = await createFacility()

        const blank = await facilityVisibilityService.hideFacility(facilityId, ' ', MODERATOR)
        expect(blank.errors).toEqual([{ field: 'reason', errorCode: ErrorCode.REQUIRED, httpStatus: 400 }])

        const notHidden = await facilityVisibilityService.unhideFacility(facilityId, MODERATOR)
        expect(notHidden.errors?.[0]?.errorCode).toBe(ErrorCode.NOT_HIDDEN)

        await hide(facilityId)
        const again = await facilityVisibilityService.hideFacility(facilityId, reason(), MODERATOR)
        expect(again.errors?.[0]).toMatchObject({ field: 'hideFacility', errorCode: ErrorCode.ALREADY_HIDDEN })

        const missing = await facilityVisibilityService.hideFacility(
            faker.string.uuid(), reason(), MODERATOR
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
            .set({ hidden_reason: reason() })
            .where('id', '=', facilityId)
            .execute()).rejects.toThrow(/facilities_hidden_reason/)
    })
})

describe('hidden and archived', () => {
    it('refuses to hide an archived facility', async () => {
        const facilityId = await createFacility()
        expect((await archiveService.archiveFacility(facilityId, reason(), MODERATOR)).hasErrors).toBe(false)

        const hidden = await facilityVisibilityService.hideFacility(facilityId, reason(), MODERATOR)

        expect(hidden.errors?.[0]).toMatchObject({ field: 'hideFacility', errorCode: ErrorCode.ALREADY_ARCHIVED })
    })

    it('archives a hidden facility and unhides it in the same write', async () => {
        const facilityId = await createFacility()
        await hide(facilityId)

        const archived = await archiveService.archiveFacility(facilityId, reason(), MODERATOR)
        expect(archived.hasErrors).toBe(false)
        expect(archived.data).toMatchObject({ hiddenAt: null, hiddenReason: null })
        expect(archived.data.archivedAt).not.toBeNull()

        const row = await db.selectFrom('facilities')
            .select(['archived_at', 'hidden_at', 'hidden_reason', 'hidden_by'])
            .where('id', '=', facilityId)
            .executeTakeFirstOrThrow()
        expect(row).toMatchObject({ hidden_at: null, hidden_reason: null, hidden_by: null })
        expect(row.archived_at).not.toBeNull()
    })

    it('brings an archived, once-hidden facility back listed when it is unarchived', async () => {
        const facilityId = await createFacility()
        await hide(facilityId)
        expect((await archiveService.archiveFacility(facilityId, reason(), MODERATOR)).hasErrors).toBe(false)

        const restored = await archiveService.unarchiveFacility(facilityId, MODERATOR)

        expect(restored.hasErrors).toBe(false)
        expect(restored.data).toMatchObject({ archivedAt: null, hiddenAt: null })
    })

    it('is enforced by the database', async () => {
        const facilityId = await createFacility()
        await hide(facilityId)

        await expect(db.updateTable('facilities')
            .set({ archived_at: new Date().toISOString(), archived_reason: reason(), archived_by: MODERATOR })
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
        const featureId = fakeMapsFeatureId()
        const placeId = featureIdToPlaceId(...featureId.split(':') as [string, string])
        const name = uniqueClinicName()
        const pin = { latitude: 33.1, longitude: 131.1 }
        await db.updateTable('facilities')
            .set({ name_en: name, google_place_id: placeId, map_latitude: pin.latitude, map_longitude: pin.longitude })
            .where('id', '=', facilityId)
            .execute()
        await hide(facilityId)
        const url = mapsPlaceUrl(name, pin, featureId)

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
        // An admin sets the clinic up for booking with a plan (docs/listing-claims.md).
        await ensureBookingPlan(facilityId, null)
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
