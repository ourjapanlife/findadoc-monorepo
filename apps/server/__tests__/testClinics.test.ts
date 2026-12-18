import { afterAll, describe, expect, it } from 'vitest'
import { faker } from '@faker-js/faker'
import { ListingClaimDocumentKind, ListingClaimStatus } from '@findadoc/graphql'
import type { User } from '../src/auth.js'
import { db } from '../src/kyselyClient.js'
import { listingAccessFor, type ListingAccess } from '../src/listing/access.js'
import * as claimService from '../src/listing/claimService.js'
import { isClaimableFacility } from '../src/listing/claimRules.js'
import * as facilityService from '../src/services/facilityService.js'
import * as professionalService from '../src/services/healthcareProfessionalService.js'
import { storeLocalBookingUpload } from '../src/storage/objectStorage.js'
import {
    createTestClinic,
    parseCommand,
    removeTestClinic,
    resetTestClinic,
    TEST_HIDDEN_REASON
} from '../utils/testClinics.js'

const MODERATOR = 'test|moderator'
const createdFacilityIds: string[] = []

afterAll(async () => {
    if (createdFacilityIds.length === 0) {
        return
    }
    const doctors = await db.selectFrom('hps_facilities')
        .select('hps_id')
        .where('facilities_id', 'in', createdFacilityIds)
        .execute()
    await db.deleteFrom('clinic_memberships').where('facility_id', 'in', createdFacilityIds).execute()
    await db.deleteFrom('facilities').where('id', 'in', createdFacilityIds).execute()
    if (doctors.length > 0) {
        await db.deleteFrom('hps').where('id', 'in', doctors.map(doctor => doctor.hps_id)).execute()
    }
})

async function newTestClinic(): Promise<{ facilityId: string, professionalId: string, label: string }> {
    const label = `Vitest ${faker.string.alphanumeric(8)}`
    const report = await createTestClinic(db, { label, phone: '+819012345678', email: null, website: null }, true)
    if (report.facilityId === null || report.professionalId === null) {
        throw new Error('createTestClinic wrote nothing')
    }
    createdFacilityIds.push(report.facilityId)
    return { facilityId: report.facilityId, professionalId: report.professionalId, label }
}

function fakeUser(): User {
    return {
        sub: `auth0|${faker.string.alphanumeric(24)}`,
        name: faker.person.fullName(),
        email: faker.internet.exampleEmail().toLowerCase(),
        emailVerified: true,
        roles: [],
        scope: ''
    }
}

async function approvedClaim(facilityId: string, access: ListingAccess): Promise<string> {
    const started = await claimService.startListingClaim(facilityId, access)
    expect(started.errors).toBeUndefined()
    const claimId = started.data.id
    await claimService.updateListingClaim({ claimId, claimantName: 'Test Claimant', claimantTitle: '院長', attest: true }, access)
    const upload = await claimService.createListingClaimDocumentUploadUrl(
        { claimId, contentType: 'application/pdf', byteSize: 9 },
        access,
        'http://127.0.0.1:4000'
    )
    await storeLocalBookingUpload(upload.data.objectKey, Buffer.from('%PDF-1.4\n'), 'application/pdf')
    await claimService.setListingClaimDocument({
        claimId,
        kind: ListingClaimDocumentKind.InsuranceDesignation,
        objectKey: upload.data.objectKey
    }, access)
    expect((await claimService.submitListingClaim(claimId, access)).data.status).toBe(ListingClaimStatus.Pending)
    const code = await claimService.startListingClaimCall(claimId)
    expect((await claimService.confirmListingClaimContactCode(claimId, code.data, access)).errors).toBeUndefined()
    expect((await claimService.decideListingClaim({ claimId, approve: true }, MODERATOR)).errors).toBeUndefined()
    return claimId
}

describe('test clinic command line', () => {
    it('reads a create command and strips the phone number', () => {
        expect(parseCommand(['node', 'testClinics.ts', 'create', '--label', 'William', '--phone', '+81 90-1234-5678']))
            .toEqual({
                kind: 'create',
                options: { label: 'William', phone: '+819012345678', email: null, website: null }
            })
    })

    it('refuses a create without a phone, and a reset without a clinic id', () => {
        expect(() => parseCommand(['create', '--label', 'William'])).toThrow('--phone')
        expect(() => parseCommand(['reset', '--facility', 'not-an-id'])).toThrow('--facility')
        expect(() => parseCommand(['create', '--label', 'W', '--phone', '+819012345678', '--website', 'http://a.jp']))
            .toThrow('https')
        expect(() => parseCommand([])).toThrow('Usage')
    })
})

describe('test clinics', () => {
    it('lets only a test clinic be claimed while hidden', () => {
        const hidden = {
            city_id: 'city',
            online: false,
            verification_status: 'CONFIRMED',
            archived_at: null,
            hidden_at: '2026-12-18T00:00:00Z'
        }
        expect(isClaimableFacility(hidden)).toBe(false)
        expect(isClaimableFacility({ ...hidden, is_test: true })).toBe(true)
        expect(isClaimableFacility({ ...hidden, is_test: true, archived_at: '2026-12-18T00:00:00Z' })).toBe(false)
    })

    it('makes nothing on a dry-run', async () => {
        const before = await db.selectFrom('facilities').select(eb => eb.fn.countAll<string>().as('count'))
            .where('is_test', '=', true).executeTakeFirstOrThrow()
        const report = await createTestClinic(db, { label: 'Dry', phone: '+819012345678', email: null, website: null }, false)
        const after = await db.selectFrom('facilities').select(eb => eb.fn.countAll<string>().as('count'))
            .where('is_test', '=', true).executeTakeFirstOrThrow()
        expect(report.facilityId).toBeNull()
        expect(after.count).toBe(before.count)
    })

    it('creates a hidden clinic with a test doctor, kept out of public lists but read by id', async () => {
        const { facilityId, professionalId, label } = await newTestClinic()
        const facility = await db.selectFrom('facilities')
            .select(['hidden_at', 'hidden_reason', 'is_test', 'name_en'])
            .where('id', '=', facilityId)
            .executeTakeFirstOrThrow()
        expect(facility.is_test).toBe(true)
        expect(facility.hidden_at).not.toBeNull()
        expect(facility.hidden_reason).toBe(TEST_HIDDEN_REASON)
        expect(facility.name_en).toContain(label)

        const listed = await facilityService.searchFacilities({ query: label })
        expect(listed.data.map(found => found.id)).not.toContain(facilityId)
        expect((await facilityService.getFacilityById(facilityId)).data.id).toBe(facilityId)

        const doctors = await professionalService.searchProfessionals({ ids: [professionalId] })
        expect(doctors.data).toEqual([])
        expect((await professionalService.getHealthcareProfessionalById(professionalId)).data.id).toBe(professionalId)
    })

    it('refuses to show a test clinic on the site', async () => {
        const { facilityId } = await newTestClinic()
        await expect(db.updateTable('facilities')
            .set({ hidden_at: null, hidden_reason: null, hidden_by: null })
            .where('id', '=', facilityId)
            .execute()).rejects.toThrow('facilities_test_is_hidden')
    })

    it('is claimed, then reset to unclaimed, then removed', async () => {
        const { facilityId, professionalId } = await newTestClinic()
        const owner = fakeUser()
        await approvedClaim(facilityId, await listingAccessFor(owner))
        // The owner already manages it, so a new claim is refused until the reset.
        const second = await claimService.startListingClaim(facilityId, await listingAccessFor(owner))
        expect(second.hasErrors).toBe(true)

        const planned = await resetTestClinic(db, facilityId, false)
        expect(planned).toMatchObject({ claims: 1, memberships: 1, verifications: 1, claimDocumentsLeftInS3: 1 })

        const reset = await resetTestClinic(db, facilityId, true)
        expect(reset.claims).toBe(1)
        const again = await claimService.startListingClaim(facilityId, await listingAccessFor(owner))
        expect(again.errors).toBeUndefined()

        const removed = await removeTestClinic(db, facilityId, true)
        expect(removed).toMatchObject({ facilities: 1, professionals: 1 })
        expect(await db.selectFrom('facilities').select('id').where('id', '=', facilityId).executeTakeFirst())
            .toBeUndefined()
        expect(await db.selectFrom('hps').select('id').where('id', '=', professionalId).executeTakeFirst())
            .toBeUndefined()
    })

    it('leaves a real clinic alone', async () => {
        const real = await db.selectFrom('facilities').select('id').where('is_test', '=', false)
            .executeTakeFirstOrThrow()
        await expect(resetTestClinic(db, real.id, true)).rejects.toThrow('not a test clinic')
        await expect(removeTestClinic(db, real.id, true)).rejects.toThrow('not a test clinic')
    })
})
