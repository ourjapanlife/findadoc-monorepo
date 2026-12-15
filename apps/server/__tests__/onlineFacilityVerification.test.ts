import { afterAll, describe, expect, it } from 'vitest'
import { faker, fakerJA } from '@faker-js/faker'
import { FacilityVerificationStatus } from '@findadoc/graphql'
import { db } from '../src/kyselyClient.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { ErrorCode } from '../src/result.js'
import { resolveOnlineFacilityStatus } from '../src/services/facilityPublication.js'
import * as facilityService from '../src/services/facilityService.js'
import { removeTestFacility } from './fixtures/removeTestFacility.js'

const MODERATOR = 'test|moderator'
const createdFacilityIds: string[] = []

function httpsWebsite(): string {
    return faker.internet.url({ protocol: 'https', appendSlash: false })
}

function onlineFacilityInput(website: string) {
    return {
        nameEn: faker.company.name(),
        nameJa: fakerJA.company.name(),
        online: true,
        contact: { phone: `+8135${faker.string.numeric(7)}`, website }
    }
}

async function createOnlineFacility(website = httpsWebsite()): Promise<string> {
    const created = await facilityService.createFacility(onlineFacilityInput(website), MODERATOR)
    expect(created.hasErrors).toBe(false)
    createdFacilityIds.push(created.data.id)
    return created.data.id
}

async function storedStatus(id: string): Promise<string | undefined> {
    const row = await db.selectFrom('facilities').select('verification_status').where('id', '=', id).executeTakeFirst()
    return row?.verification_status
}

function confirm(id: string) {
    return facilityService.updateFacility(id, { verificationStatus: FacilityVerificationStatus.Confirmed }, MODERATOR)
}

afterAll(async () => {
    for (const id of createdFacilityIds) {
        await removeTestFacility(id)
    }
})

describe('resolveOnlineFacilityStatus', () => {
    const names = { nameEn: faker.company.name(), nameJa: fakerJA.company.name() }

    it('confirms an online facility with an https website and both names', () => {
        expect(resolveOnlineFacilityStatus({
            ...names,
            requested: FacilityVerificationStatus.Confirmed,
            currentStatus: null,
            website: httpsWebsite()
        })).toEqual({ data: FacilityVerificationStatus.Confirmed, hasErrors: false })
    })

    it('refuses to confirm an online facility without an https website', () => {
        for (const website of ['', null, 'http://clinic.example.jp']) {
            const result = resolveOnlineFacilityStatus({
                ...names,
                requested: FacilityVerificationStatus.Confirmed,
                currentStatus: null,
                website
            })
            expect(result.hasErrors).toBe(true)
            expect(result.errors).toEqual([
                { field: 'contact.website', errorCode: ErrorCode.ONLINE_WEBSITE_REQUIRED, httpStatus: 400 }
            ])
        }
    })

    it('refuses to confirm an online facility missing a name', () => {
        const result = resolveOnlineFacilityStatus({
            nameEn: names.nameEn,
            nameJa: ' ',
            requested: FacilityVerificationStatus.Confirmed,
            currentStatus: null,
            website: httpsWebsite()
        })
        expect(result.errors).toEqual([{ field: 'nameJa', errorCode: ErrorCode.REQUIRED, httpStatus: 400 }])
    })

    it('stores any other choice as UNVERIFIED_LOCATION, since an online facility has no city', () => {
        for (const requested of [FacilityVerificationStatus.Unverified, null]) {
            expect(resolveOnlineFacilityStatus({
                ...names,
                requested,
                currentStatus: FacilityVerificationStatus.Confirmed,
                website: httpsWebsite()
            }).data).toBe(FacilityVerificationStatus.UnverifiedLocation)
        }
    })

    it('keeps a confirmed status when none is sent, and checks the website again', () => {
        const kept = { ...names, requested: undefined, currentStatus: FacilityVerificationStatus.Confirmed }
        expect(resolveOnlineFacilityStatus({ ...kept, website: httpsWebsite() }).data)
            .toBe(FacilityVerificationStatus.Confirmed)
        expect(resolveOnlineFacilityStatus({ ...kept, website: '' }).hasErrors).toBe(true)
    })
})

describe('confirming an online facility', () => {
    it('creates an online facility as unverified until a moderator confirms it', async () => {
        const id = await createOnlineFacility()

        expect(await storedStatus(id)).toBe(FacilityVerificationStatus.UnverifiedLocation)
    })

    it('confirms an online facility with an https website on update', async () => {
        const id = await createOnlineFacility()

        const updated = await facilityService.updateFacility(
            id,
            { verificationStatus: FacilityVerificationStatus.Confirmed },
            MODERATOR
        )

        expect(updated.hasErrors).toBe(false)
        expect(updated.data.verificationStatus).toBe(FacilityVerificationStatus.Confirmed)
        expect(await storedStatus(id)).toBe(FacilityVerificationStatus.Confirmed)
    })

    it('keeps the confirmation on a later name edit', async () => {
        const id = await createOnlineFacility()
        await confirm(id)

        const renamed = await facilityService.updateFacility(id, { nameEn: faker.company.name() }, MODERATOR)

        expect(renamed.hasErrors).toBe(false)
        expect(await storedStatus(id)).toBe(FacilityVerificationStatus.Confirmed)
    })

    it('creates a confirmed online facility', async () => {
        const created = await facilityService.createFacility({
            ...onlineFacilityInput(httpsWebsite()),
            verificationStatus: FacilityVerificationStatus.Confirmed
        }, MODERATOR)

        expect(created.hasErrors).toBe(false)
        createdFacilityIds.push(created.data.id)
        expect(await storedStatus(created.data.id)).toBe(FacilityVerificationStatus.Confirmed)
    })

    it('refuses to confirm an online facility with no website', async () => {
        const id = await createOnlineFacility('')

        const updated = await facilityService.updateFacility(
            id,
            { verificationStatus: FacilityVerificationStatus.Confirmed },
            MODERATOR
        )

        expect(updated.hasErrors).toBe(true)
        expect(updated.errors?.[0]?.errorCode).toBe(ErrorCode.ONLINE_WEBSITE_REQUIRED)
        expect(await storedStatus(id)).toBe(FacilityVerificationStatus.UnverifiedLocation)
    })

    it('refuses to clear the website of a confirmed online facility', async () => {
        const id = await createOnlineFacility()
        await confirm(id)

        const cleared = await facilityService.updateFacility(
            id,
            { contact: { phone: `+8135${faker.string.numeric(7)}`, website: '' } },
            MODERATOR
        )

        expect(cleared.hasErrors).toBe(true)
        expect(cleared.errors?.[0]?.errorCode).toBe(ErrorCode.ONLINE_WEBSITE_REQUIRED)
        expect(await storedStatus(id)).toBe(FacilityVerificationStatus.Confirmed)
    })

    it('still refuses to confirm an in-person facility with no city', async () => {
        const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), MODERATOR)
        expect(created.hasErrors).toBe(false)
        createdFacilityIds.push(created.data.id)

        const updated = await facilityService.updateFacility(
            created.data.id,
            { verificationStatus: FacilityVerificationStatus.Confirmed },
            MODERATOR
        )

        expect(updated.hasErrors).toBe(true)
        expect(updated.errors?.[0]?.field).toBe('cityId')
        expect(await storedStatus(created.data.id)).toBe(FacilityVerificationStatus.UnverifiedLocation)
    })

    it('still refuses an in-person facility with no place id, even with a confirmed status asked for', async () => {
        const created = await facilityService.createFacility({
            ...generateRandomCreateFacilityInput(),
            googlePlaceId: null,
            contact: { ...generateRandomCreateFacilityInput().contact, googleMapsUrl: 'https://example.com/clinic' },
            verificationStatus: FacilityVerificationStatus.Confirmed
        }, MODERATOR)

        expect(created.hasErrors).toBe(true)
    })

    it('refuses in the database to confirm an online row with no https website', async () => {
        const id = await createOnlineFacility('')

        await expect(db.updateTable('facilities')
            .set({ verification_status: FacilityVerificationStatus.Confirmed })
            .where('id', '=', id)
            .execute()).rejects.toThrow(/facilities_confirmed_requires_city/)
    })

    it('refuses in the database to confirm an in-person row with no city', async () => {
        const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), MODERATOR)
        createdFacilityIds.push(created.data.id)

        await expect(db.updateTable('facilities')
            .set({ verification_status: FacilityVerificationStatus.Confirmed })
            .where('id', '=', created.data.id)
            .execute()).rejects.toThrow(/facilities_confirmed_requires_city/)
    })
})
