import { describe, expect, it } from 'vitest'
import { faker } from '@faker-js/faker'
import type { ContactInput } from '@findadoc/graphql'
import { isAcceptedUpdateWebsite } from '../src/validation/validateWebsite.js'
import * as facilityService from '../src/services/facilityService.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { db } from '../src/kyselyClient.js'
import { asJsonb } from '../utils/dbUtils.js'
import { ErrorCode } from '../src/result.js'

describe('isAcceptedUpdateWebsite', () => {
    const legacyWebsite = 'http://clinic.example.jp'

    it('accepts any https website', () => {
        expect(isAcceptedUpdateWebsite('https://clinic.example.jp', null)).toBe(true)
        expect(isAcceptedUpdateWebsite('https://clinic.example.jp', legacyWebsite)).toBe(true)
    })

    it('accepts a website that is not https only when it is the stored value', () => {
        expect(isAcceptedUpdateWebsite(legacyWebsite, legacyWebsite)).toBe(true)
        expect(isAcceptedUpdateWebsite('http://other.example.jp', legacyWebsite)).toBe(false)
        expect(isAcceptedUpdateWebsite(legacyWebsite, 'https://clinic.example.jp')).toBe(false)
        expect(isAcceptedUpdateWebsite(legacyWebsite, null)).toBe(false)
    })
})

describe('facility update with a legacy website', () => {
    const legacyWebsite = 'http://clinic.example.jp'

    async function facilityWithLegacyWebsite(): Promise<{ id: string, contact: ContactInput }> {
        const input = generateRandomCreateFacilityInput()
        const created = await facilityService.createFacility(input, 'test|moderator')
        expect(created.hasErrors).toBe(false)
        const contact = { ...input.contact, website: legacyWebsite }
        await db.updateTable('facilities')
            .set({ contact: asJsonb(contact) })
            .where('id', '=', created.data.id)
            .execute()
        return { id: created.data.id, contact }
    }

    async function storedWebsite(id: string): Promise<unknown> {
        const row = await db.selectFrom('facilities').select('contact').where('id', '=', id).executeTakeFirstOrThrow()
        return (row.contact as { website?: unknown }).website
    }

    it('keeps the unchanged legacy website so another contact field can be edited', async () => {
        const facility = await facilityWithLegacyWebsite()
        const result = await facilityService.updateFacility(facility.id, {
            contact: { ...facility.contact, email: faker.internet.exampleEmail() }
        }, 'test|moderator')

        expect(result.hasErrors).toBe(false)
        expect(await storedWebsite(facility.id)).toBe(legacyWebsite)
    })

    it('refuses a new website that is not https', async () => {
        const facility = await facilityWithLegacyWebsite()
        const result = await facilityService.updateFacility(facility.id, {
            contact: { ...facility.contact, website: 'http://other.example.jp' }
        }, 'test|moderator')

        expect(result.errors).toContainEqual({ field: 'website', errorCode: ErrorCode.INVALID_WEBSITE, httpStatus: 400 })
        expect(await storedWebsite(facility.id)).toBe(legacyWebsite)
    })

    it('refuses a stale form that resends the legacy website after it was fixed', async () => {
        const facility = await facilityWithLegacyWebsite()
        const fixed = await facilityService.updateFacility(facility.id, {
            contact: { ...facility.contact, website: 'https://clinic.example.jp' }
        }, 'test|moderator')
        expect(fixed.hasErrors).toBe(false)

        const stale = await facilityService.updateFacility(facility.id, {
            contact: { ...facility.contact, email: faker.internet.exampleEmail() }
        }, 'test|moderator')

        expect(stale.errors).toContainEqual({ field: 'website', errorCode: ErrorCode.INVALID_WEBSITE, httpStatus: 400 })
        expect(await storedWebsite(facility.id)).toBe('https://clinic.example.jp')
    })
})
