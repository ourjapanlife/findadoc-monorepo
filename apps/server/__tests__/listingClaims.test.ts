import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { faker, fakerJA } from '@faker-js/faker'
import {
    ClinicMemberRole,
    Degree,
    FacilityVerificationStatus,
    ListingChangeRequestStatus,
    ListingClaimDocumentKind,
    ListingClaimStatus,
    type ListingClaim,
    Locale,
    PaymentType,
    ProfessionalLicenseStatus,
    Specialty,
    type ContactInput
} from '@findadoc/graphql'
import type { User } from '../src/auth.js'
import { bookingAccessFor } from '../src/booking/access.js'
import type { OutboundEmail } from '../src/email/sesClient.js'
import { db } from '../src/kyselyClient.js'
import { listingAccessFor, type ListingAccess } from '../src/listing/access.js'
import * as changeRequests from '../src/listing/changeRequests.js'
import * as claimService from '../src/listing/claimService.js'
import {
    contactCodeMatches,
    emailMatchesWebsite,
    hashContactCode,
    isClaimableFacility
} from '../src/listing/claimRules.js'
import * as listingService from '../src/listing/listingService.js'
import * as professionalService from '../src/listing/professionalService.js'
import { purgeListingData } from '../src/listing/purge.js'
import { ErrorCode, type Result } from '../src/result.js'
import { generateProfessionalNames } from '../src/fakeData/fakeHealthcareProfessionals.js'
import { storeLocalBookingUpload } from '../src/storage/objectStorage.js'
import { asJsonb } from '../utils/dbUtils.js'

const MODERATOR = 'test|moderator'
const createdFacilityIds: string[] = []
const createdProfessionalIds: string[] = []
let cityId = ''

function contactFor(website: string, email: string | null): ContactInput {
    return {
        phone: '+81355550100',
        email,
        website,
        googleMapsUrl: 'https://www.google.com/maps/search/?api=1&query=35.65,139.74',
        address: {
            postalCode: '105-0011',
            prefectureEn: 'Tokyo',
            cityEn: 'Minato',
            addressLine1En: '1-1-1 Shibakoen',
            addressLine2En: '2F',
            prefectureJa: '東京都',
            cityJa: '港区',
            addressLine1Ja: '芝公園1-1-1',
            addressLine2Ja: '2階'
        }
    }
}

async function insertFacility(options: {
    published: boolean
    website?: string
    email?: string | null
}): Promise<string> {
    const now = new Date().toISOString()
    const row = await db.insertInto('facilities')
        .values({
            code: null,
            name_en: faker.company.name(),
            name_ja: fakerJA.company.name(),
            contact: contactFor(
                options.website ?? faker.internet.url(),
                options.email === undefined ? faker.internet.exampleEmail() : options.email
            ),
            map_latitude: 35.65,
            map_longitude: 139.74,
            created_date: now,
            updated_date: now,
            firestore_id: null,
            payment_options: JSON.stringify([{ paymentType: PaymentType.Cash, paymentBrands: [] }]),
            city_id: options.published ? cityId : null,
            google_place_id: `ChIJlistingClaimTest${randomUUID().slice(0, 8)}`,
            source: null,
            verification_status: options.published
                ? FacilityVerificationStatus.Confirmed
                : FacilityVerificationStatus.UnverifiedLocation,
            supported_languages: JSON.stringify([Locale.EnUs])
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    createdFacilityIds.push(row.id)
    return row.id
}

async function insertProfessional(facilityId: string): Promise<string> {
    const now = new Date().toISOString()
    const row = await db.insertInto('hps')
        .values({
            names: asJsonb(generateProfessionalNames()),
            // Every professional has a primary license (AGENTS.md, Licenses).
            degrees: asJsonb([Degree.Md]),
            primary_license: Degree.Md,
            additional_credentials: asJsonb([]),
            license_review: null,
            license_recommendation: null,
            specialties: asJsonb([]),
            spoken_languages: asJsonb([Locale.JaJp]),
            additional_info_for_patients: null,
            email: null,
            created_date: now,
            updated_date: now
        })
        .returning('id')
        .executeTakeFirstOrThrow()
    await db.insertInto('hps_facilities').values({ hps_id: row.id, facilities_id: facilityId }).execute()
    createdProfessionalIds.push(row.id)
    return row.id
}

/** A signed-in person. Auth0 verified the email unless the test says otherwise. */
function fakeUser(email: string = faker.internet.exampleEmail().toLowerCase(), emailVerified = true): User {
    return { sub: `auth0|${faker.string.alphanumeric(24)}`, name: faker.person.fullName(), email, emailVerified, roles: [], scope: '' }
}

function errorCodes(result: Result<unknown>): ErrorCode[] {
    return (result.errors ?? []).map(error => error.errorCode)
}

/** Uploads a small PDF to the local store and attaches it, the way the clinics app does. */
async function attachDocument(claimId: string, access: ListingAccess): Promise<void> {
    const upload = await claimService.createListingClaimDocumentUploadUrl(
        { claimId, contentType: 'application/pdf', byteSize: 9 },
        access,
        'http://127.0.0.1:4000'
    )
    expect(upload.errors).toBeUndefined()
    await storeLocalBookingUpload(upload.data.objectKey, Buffer.from('%PDF-1.4\n'), 'application/pdf')
    const attached = await claimService.setListingClaimDocument({
        claimId,
        kind: ListingClaimDocumentKind.InsuranceDesignation,
        objectKey: upload.data.objectKey
    }, access)
    expect(attached.errors).toBeUndefined()
}

/** Takes a claim through every claimant step, with the moderator's phone call. */
async function submittedClaim(facilityId: string, user: User): Promise<string> {
    const access = await listingAccessFor(user)
    const started = await claimService.startListingClaim(facilityId, access)
    expect(started.errors).toBeUndefined()
    const claimId = started.data.id
    await claimService.updateListingClaim({
        claimId,
        claimantName: faker.person.fullName(),
        claimantTitle: '院長',
        attest: true
    }, access)
    await attachDocument(claimId, access)
    const submitted = await claimService.submitListingClaim(claimId, access)
    expect(submitted.data.status).toBe(ListingClaimStatus.Pending)
    // The moderator calls once the claim is in the queue.
    const code = await claimService.startListingClaimCall(claimId)
    expect(code.errors).toBeUndefined()
    expect((await claimService.confirmListingClaimContactCode(claimId, code.data, access)).errors).toBeUndefined()
    return claimId
}

/** A published facility whose owner had a claim approved. */
async function ownedFacility(): Promise<{ facilityId: string, owner: User }> {
    const facilityId = await insertFacility({ published: true })
    const owner = fakeUser()
    const claimId = await submittedClaim(facilityId, owner)
    expect((await claimService.decideListingClaim({ claimId, approve: true }, MODERATOR)).errors).toBeUndefined()
    return { facilityId, owner }
}

beforeAll(async () => {
    const city = await db.selectFrom('cities').select('id').orderBy('lg_code').executeTakeFirstOrThrow()
    cityId = city.id
})

afterAll(async () => {
    if (createdProfessionalIds.length > 0) {
        await db.deleteFrom('hps').where('id', 'in', createdProfessionalIds).execute()
    }
    if (createdFacilityIds.length > 0) {
        // Claims, memberships, plans, verifications, and change requests cascade with the facility.
        await db.deleteFrom('clinic_memberships').where('facility_id', 'in', createdFacilityIds).execute()
        await db.deleteFrom('facilities').where('id', 'in', createdFacilityIds).execute()
    }
})

describe('listing claim rules', () => {
    it('matches an email on the clinic website domain', () => {
        expect(emailMatchesWebsite('info@clinic-a.jp', 'https://www.clinic-a.jp/en/')).toBe(true)
        expect(emailMatchesWebsite('info@clinic-a.jp', 'https://clinic-a.jp')).toBe(true)
    })

    it('does not match another domain, a shared mail host, or a missing website', () => {
        expect(emailMatchesWebsite('info@clinic-b.jp', 'https://www.clinic-a.jp')).toBe(false)
        expect(emailMatchesWebsite('someone@gmail.com', 'https://sites.gmail.com')).toBe(false)
        expect(emailMatchesWebsite('info@clinic-a.jp', null)).toBe(false)
        expect(emailMatchesWebsite('info@a.jp', 'https://www.notclinic-a.jp')).toBe(false)
    })

    it('checks a code against its hash, ignoring spaces and hyphens', () => {
        const claimId = randomUUID()
        const hash = hashContactCode(claimId, '012345')
        expect(contactCodeMatches(claimId, '012 345', hash)).toBe(true)
        expect(contactCodeMatches(claimId, '012-345', hash)).toBe(true)
        expect(contactCodeMatches(claimId, '012346', hash)).toBe(false)
        expect(contactCodeMatches(randomUUID(), '012345', hash)).toBe(false)
    })

    it('claims only a facility visitors can see', () => {
        const published = {
            city_id: randomUUID(),
            online: false,
            verification_status: FacilityVerificationStatus.Confirmed,
            archived_at: null,
            hidden_at: null
        }
        expect(isClaimableFacility(published)).toBe(true)
        expect(isClaimableFacility({ ...published, hidden_at: new Date().toISOString() })).toBe(false)
        expect(isClaimableFacility({ ...published, city_id: null })).toBe(false)
        expect(isClaimableFacility({
            ...published,
            city_id: null,
            online: true,
            verification_status: FacilityVerificationStatus.UnverifiedLocation
        })).toBe(false)
    })
})

describe('listing claims', () => {
    it('needs a verified email to start', async () => {
        const facilityId = await insertFacility({ published: true })
        const access = await listingAccessFor(fakeUser(undefined, false))

        const result = await claimService.startListingClaim(facilityId, access)

        expect(errorCodes(result)).toEqual([ErrorCode.FORBIDDEN])
    })

    it('refuses an unpublished facility', async () => {
        const facilityId = await insertFacility({ published: false })
        const access = await listingAccessFor(fakeUser())

        expect(errorCodes(await claimService.startListingClaim(facilityId, access)))
            .toEqual([ErrorCode.LISTING_NOT_CLAIMABLE])
    })

    it('skips the phone call when the email is on the clinic website domain', async () => {
        const domain = `clinic-${faker.string.alphanumeric(8).toLowerCase()}.jp`
        const facilityId = await insertFacility({ published: true, website: `https://www.${domain}` })
        const access = await listingAccessFor(fakeUser(`info@${domain}`))

        const started = await claimService.startListingClaim(facilityId, access)

        expect(started.data.emailDomainMatched).toBe(true)
        expect(started.data.contactVerified).toBe(true)
        expect(errorCodes(await claimService.startListingClaimCall(started.data.id)))
            .toEqual([ErrorCode.LISTING_CLAIM_STATUS_CHANGED])
    })

    it('returns the same open claim when started twice', async () => {
        const facilityId = await insertFacility({ published: true })
        const access = await listingAccessFor(fakeUser())

        const first = await claimService.startListingClaim(facilityId, access)
        const second = await claimService.startListingClaim(facilityId, access)

        expect(second.data.id).toBe(first.data.id)
    })

    it('locks the contact step until a moderator calls, and after five wrong codes', async () => {
        const facilityId = await insertFacility({ published: true })
        const access = await listingAccessFor(fakeUser())
        const claimId = (await claimService.startListingClaim(facilityId, access)).data.id

        expect(errorCodes(await claimService.confirmListingClaimContactCode(claimId, '000000', access)))
            .toEqual([ErrorCode.CONTACT_CODE_LOCKED])

        const code = (await claimService.startListingClaimCall(claimId)).data
        const wrong = code === '999999' ? '999998' : '999999'
        for (let attempt = 0; attempt < 5; attempt += 1) {
            expect(errorCodes(await claimService.confirmListingClaimContactCode(claimId, wrong, access)))
                .toEqual([ErrorCode.CONTACT_CODE_WRONG])
        }
        expect(errorCodes(await claimService.confirmListingClaimContactCode(claimId, code, access)))
            .toEqual([ErrorCode.CONTACT_CODE_LOCKED])

        // A new call resets the tries.
        const fresh = (await claimService.startListingClaimCall(claimId)).data
        const confirmed = await claimService.confirmListingClaimContactCode(claimId, fresh, access)
        expect(confirmed.data.contactVerified).toBe(true)
    })

    it('refuses to send a claim that is missing a step', async () => {
        const facilityId = await insertFacility({ published: true })
        const access = await listingAccessFor(fakeUser())
        const claimId = (await claimService.startListingClaim(facilityId, access)).data.id
        await claimService.updateListingClaim({
            claimId,
            claimantName: faker.person.fullName(),
            claimantTitle: '事務長',
            attest: true
        }, access)

        expect(errorCodes(await claimService.submitListingClaim(claimId, access)))
            .toEqual([ErrorCode.LISTING_CLAIM_INCOMPLETE])
    })

    it('sends a claim before the phone check, and approves it only once the check passes', async () => {
        const facilityId = await insertFacility({ published: true })
        const access = await listingAccessFor(fakeUser())
        const claimId = (await claimService.startListingClaim(facilityId, access)).data.id
        await claimService.updateListingClaim({
            claimId,
            claimantName: faker.person.fullName(),
            claimantTitle: '院長',
            attest: true
        }, access)
        await attachDocument(claimId, access)

        const submitted = await claimService.submitListingClaim(claimId, access)
        expect(submitted.data.status).toBe(ListingClaimStatus.Pending)
        expect(submitted.data.contactVerified).toBe(false)
        expect(errorCodes(await claimService.decideListingClaim({ claimId, approve: true }, MODERATOR)))
            .toEqual([ErrorCode.LISTING_CLAIM_INCOMPLETE])

        const code = (await claimService.startListingClaimCall(claimId)).data
        expect((await claimService.confirmListingClaimContactCode(claimId, code, access)).data.contactVerified)
            .toBe(true)
        expect((await claimService.decideListingClaim({ claimId, approve: true }, MODERATOR)).errors)
            .toBeUndefined()
    })

    it('requires the attestation', async () => {
        const facilityId = await insertFacility({ published: true })
        const access = await listingAccessFor(fakeUser())
        const claimId = (await claimService.startListingClaim(facilityId, access)).data.id

        const result = await claimService.updateListingClaim({
            claimId,
            claimantName: faker.person.fullName(),
            claimantTitle: '院長',
            attest: false
        }, access)

        expect(errorCodes(result)).toEqual([ErrorCode.REQUIRED])
    })

    it('hides a claim from everyone but its claimant', async () => {
        const facilityId = await insertFacility({ published: true })
        const claimId = (await claimService.startListingClaim(facilityId, await listingAccessFor(fakeUser()))).data.id
        const other = await listingAccessFor(fakeUser())

        expect(errorCodes(await claimService.submitListingClaim(claimId, other))).toEqual([ErrorCode.NOT_FOUND])
        expect(await claimService.listMyListingClaims(other)).toEqual([])
    })

    it('needs a note to reject, and shows it to the claimant', async () => {
        const facilityId = await insertFacility({ published: true })
        const user = fakeUser()
        const claimId = await submittedClaim(facilityId, user)
        const note = faker.lorem.sentence()

        expect(errorCodes(await claimService.decideListingClaim({ claimId, approve: false }, MODERATOR)))
            .toEqual([ErrorCode.DECISION_NOTE_REQUIRED])
        await claimService.decideListingClaim({ claimId, approve: false, note }, MODERATOR)

        const [mine] = await claimService.listMyListingClaims(await listingAccessFor(user))
        expect(mine?.status).toBe(ListingClaimStatus.Rejected)
        expect(mine?.decisionNote).toBe(note)
        expect(await listingService.listMyListings(await listingAccessFor(user))).toEqual([])
    })

    it('makes the claimant the listing owner on approval, without opening booking', async () => {
        const { facilityId, owner } = await ownedFacility()

        const listings = await listingService.listMyListings(await listingAccessFor(owner))
        expect(listings.map(listing => [listing.facilityId, listing.role, listing.hasBookingPlan]))
            .toEqual([[facilityId, ClinicMemberRole.Owner, false]])
        // No booking plan, so the claimed owner gets no booking role at this clinic.
        expect((await bookingAccessFor(owner)).memberships.has(facilityId)).toBe(false)
    })

    it('approves a claim only once', async () => {
        const facilityId = await insertFacility({ published: true })
        const claimId = await submittedClaim(facilityId, fakeUser())

        await claimService.decideListingClaim({ claimId, approve: true }, MODERATOR)

        expect(errorCodes(await claimService.decideListingClaim({ claimId, approve: true }, MODERATOR)))
            .toEqual([ErrorCode.LISTING_CLAIM_STATUS_CHANGED])
    })

    it('opens booking roles once an admin adds a booking plan', async () => {
        const { facilityId, owner } = await ownedFacility()

        await listingService.setBookingPlan(facilityId, true, MODERATOR)

        expect((await bookingAccessFor(owner)).memberships.get(facilityId)).toBe('owner')
        const [listing] = await listingService.listMyListings(await listingAccessFor(owner))
        expect(listing?.hasBookingPlan).toBe(true)
    })
})

/** A claim with the claimant's details saved, ready for the contact check. */
async function claimWithDetails(facilityId: string): Promise<{
    claimId: string
    access: ListingAccess
    claimantName: string
}> {
    const access = await listingAccessFor(fakeUser())
    const claimId = (await claimService.startListingClaim(facilityId, access)).data.id
    const claimantName = faker.person.fullName()
    await claimService.updateListingClaim({ claimId, claimantName, claimantTitle: '事務長', attest: true }, access)
    return { claimId, access, claimantName }
}

const sentEmails: OutboundEmail[] = []

async function recordEmail(message: OutboundEmail): Promise<void> {
    sentEmails.push(message)
}

/** Asks for the contact code email, keeping what would have been sent. */
function emailCode(claimId: string, access: ListingAccess): Promise<Result<ListingClaim>> {
    return claimService.emailListingClaimContactCode(claimId, access, recordEmail)
}

function emailedCode(message: OutboundEmail | undefined): string {
    const match = /確認コード: ([0-9]{6})/.exec(message?.textBody ?? '')
    expect(match).not.toBeNull()
    return match?.[1] ?? ''
}

/** Moves the last contact code email back in time, past the 10-minute wait. */
async function backdateContactEmail(claimId: string): Promise<void> {
    await db.updateTable('listing_claims')
        .set({ contact_code_emailed_at: new Date(Date.now() - 11 * 60 * 1000).toISOString() })
        .where('id', '=', claimId)
        .execute()
}

describe('listing claim contact code by email', () => {
    beforeEach(() => {
        sentEmails.length = 0
    })

    it('emails the code to the listing email, and the code passes the contact check', async () => {
        const listingEmail = faker.internet.exampleEmail()
        const facilityId = await insertFacility({ published: true, email: listingEmail })
        const { claimId, access, claimantName } = await claimWithDetails(facilityId)

        const emailed = await emailCode(claimId, access)

        expect(emailed.errors).toBeUndefined()
        expect(emailed.data.facilityEmail).toBe(listingEmail)
        expect(emailed.data.contactCodeEmailedAt).not.toBeNull()
        expect(emailed.data.contactCodeEmailsLeft).toBe(4)
        expect(sentEmails).toHaveLength(1)
        expect(sentEmails[0]?.to).toBe(listingEmail)
        expect(sentEmails[0]?.textBody).toContain(claimantName)
        const confirmed = await claimService.confirmListingClaimContactCode(claimId, emailedCode(sentEmails[0]), access)
        expect(confirmed.data.contactVerified).toBe(true)
    })

    it('waits 10 minutes between emails and stops after five', async () => {
        const facilityId = await insertFacility({ published: true })
        const { claimId, access } = await claimWithDetails(facilityId)

        expect((await emailCode(claimId, access)).errors).toBeUndefined()
        expect(errorCodes(await emailCode(claimId, access)))
            .toEqual([ErrorCode.CONTACT_EMAIL_TOO_SOON])
        for (let sent = 1; sent < 5; sent += 1) {
            await backdateContactEmail(claimId)
            expect((await emailCode(claimId, access)).errors).toBeUndefined()
        }
        await backdateContactEmail(claimId)

        expect(errorCodes(await emailCode(claimId, access)))
            .toEqual([ErrorCode.CONTACT_EMAIL_LIMIT])
        expect(sentEmails).toHaveLength(5)
    })

    it('accepts only the newest code', async () => {
        const facilityId = await insertFacility({ published: true })
        const { claimId, access } = await claimWithDetails(facilityId)
        await emailCode(claimId, access)
        const first = emailedCode(sentEmails[0])
        await backdateContactEmail(claimId)
        await emailCode(claimId, access)
        const second = emailedCode(sentEmails[1])

        if (first !== second) {
            expect(errorCodes(await claimService.confirmListingClaimContactCode(claimId, first, access)))
                .toEqual([ErrorCode.CONTACT_CODE_WRONG])
        }
        expect((await claimService.confirmListingClaimContactCode(claimId, second, access)).data.contactVerified)
            .toBe(true)
    })

    it('refuses a listing with no email, and a claim without the claimant details', async () => {
        const noEmail = await claimWithDetails(await insertFacility({ published: true, email: null }))
        expect(errorCodes(await emailCode(noEmail.claimId, noEmail.access)))
            .toEqual([ErrorCode.CONTACT_EMAIL_UNAVAILABLE])

        const access = await listingAccessFor(fakeUser())
        const facilityId = await insertFacility({ published: true })
        const claimId = (await claimService.startListingClaim(facilityId, access)).data.id
        expect(errorCodes(await emailCode(claimId, access)))
            .toEqual([ErrorCode.CONTACT_EMAIL_UNAVAILABLE])
        expect(sentEmails).toEqual([])
    })

    it('lets only the claimant ask for the email', async () => {
        const facilityId = await insertFacility({ published: true })
        const { claimId } = await claimWithDetails(facilityId)
        const other = await listingAccessFor(fakeUser())

        expect(errorCodes(await emailCode(claimId, other)))
            .toEqual([ErrorCode.NOT_FOUND])
        expect(sentEmails).toEqual([])
    })

    it('sends nothing once the email domain already passed the check', async () => {
        const domain = `clinic-${faker.string.alphanumeric(8).toLowerCase()}.jp`
        const facilityId = await insertFacility({ published: true, website: `https://www.${domain}` })
        const access = await listingAccessFor(fakeUser(`info@${domain}`))
        const claimId = (await claimService.startListingClaim(facilityId, access)).data.id

        const result = await emailCode(claimId, access)

        expect(result.data.contactVerified).toBe(true)
        expect(sentEmails).toEqual([])
    })

    it('gives the send back when the email fails', async () => {
        const facilityId = await insertFacility({ published: true })
        const { claimId, access } = await claimWithDetails(facilityId)
        const failing = async (): Promise<void> => {
            throw new Error('SES down')
        }

        expect(errorCodes(await claimService.emailListingClaimContactCode(claimId, access, failing)))
            .toEqual([ErrorCode.INTERNAL_SERVER_ERROR])

        const retried = await emailCode(claimId, access)
        expect(retried.errors).toBeUndefined()
        expect(retried.data.contactCodeEmailsLeft).toBe(4)
    })
})

describe('managed listings', () => {
    it('saves the everyday fields at once for the owner', async () => {
        const { facilityId, owner } = await ownedFacility()
        const website = `https://www.${faker.internet.domainName()}`

        const result = await listingService.updateManagedListing({
            facilityId,
            phone: '+81355550199',
            website,
            email: '',
            supportedLanguages: [Locale.EnUs, Locale.ZhCn],
            careServices: [],
            paymentOptions: [{ paymentType: PaymentType.Cash, paymentBrands: [] }],
            openingHours: []
        }, await listingAccessFor(owner))

        expect(result.errors).toBeUndefined()
        const row = await db.selectFrom('facilities').select(['contact', 'supported_languages', 'name_en'])
            .where('id', '=', facilityId).executeTakeFirstOrThrow()
        expect(row.contact).toMatchObject({ phone: '+81355550199', website })
        expect(row.supported_languages).toEqual([Locale.EnUs, Locale.ZhCn])
        const audit = await db.selectFrom('audit_logs').select('updated_by')
            .where('updated_by', '=', owner.sub).executeTakeFirst()
        expect(audit?.updated_by).toBe(owner.sub)
    })

    it('refuses someone who does not own the listing', async () => {
        const { facilityId } = await ownedFacility()

        const result = await listingService.updateManagedListing({
            facilityId,
            phone: '+81355550199',
            supportedLanguages: [],
            careServices: [],
            paymentOptions: [],
            openingHours: []
        }, await listingAccessFor(fakeUser()))

        expect(errorCodes(result)).toEqual([ErrorCode.FORBIDDEN])
        expect(await listingService.getManagedListing(facilityId, await listingAccessFor(fakeUser()))).toBeNull()
    })

    it('sends a name change to a moderator, one open request at a time', async () => {
        const { facilityId, owner } = await ownedFacility()
        const access = await listingAccessFor(owner)
        const nameEn = faker.company.name()

        const requested = await listingService.requestListingChange({ facilityId, nameEn }, access)
        expect(requested.data.status).toBe(ListingChangeRequestStatus.Pending)
        const second = await listingService.requestListingChange({ facilityId, nameJa: fakerJA.company.name() }, access)
        expect(errorCodes(second))
            .toEqual([ErrorCode.CHANGE_REQUEST_PENDING])
        const before = await db.selectFrom('facilities').select('name_en').where('id', '=', facilityId)
            .executeTakeFirstOrThrow()
        expect(before.name_en).not.toBe(nameEn)

        const approval = { requestId: requested.data.id, approve: true }
        const decided = await changeRequests.decideChangeRequest(approval, MODERATOR)

        expect(decided.errors).toBeUndefined()
        const after = await db.selectFrom('facilities').select('name_en').where('id', '=', facilityId)
            .executeTakeFirstOrThrow()
        expect(after.name_en).toBe(nameEn)
    })

    it('refuses an empty change request', async () => {
        const { facilityId, owner } = await ownedFacility()

        expect(errorCodes(await listingService.requestListingChange({ facilityId }, await listingAccessFor(owner))))
            .toEqual([ErrorCode.CHANGE_REQUEST_EMPTY])
    })

    it('needs a city to approve an address change', async () => {
        const { facilityId, owner } = await ownedFacility()
        const requested = await listingService.requestListingChange({
            facilityId,
            address: contactFor('https://example.com', null).address
        }, await listingAccessFor(owner))

        const approval = { requestId: requested.data.id, approve: true }
        const refused = await changeRequests.decideChangeRequest(approval, MODERATOR)

        expect(errorCodes(refused)).toEqual([ErrorCode.CORRECTION_CITY_REQUIRED])
        expect((await changeRequests.pendingChangeFor({ facilityId }))?.id).toBe(requested.data.id)
    })
})

describe('doctor profiles', () => {
    it('lets the owner invite a doctor linked to the clinic, and the doctor claim it by email', async () => {
        const { facilityId, owner } = await ownedFacility()
        const professionalId = await insertProfessional(facilityId)
        const doctor = fakeUser()

        const invited = await listingService.inviteProfessional(
            { facilityId, professionalId, email: doctor.email },
            await listingAccessFor(owner)
        )

        expect(invited.data).toMatchObject({ professionalId, invitedEmail: doctor.email, claimed: false })
        const doctorAccess = await listingAccessFor(doctor)
        expect(doctorAccess.professionalId).toBe(professionalId)
        expect((await professionalService.getMyProfessionalProfile(doctorAccess))?.licenseStatus)
            .toBe(ProfessionalLicenseStatus.Unsubmitted)
    })

    it('does not claim a doctor invite for an unverified email', async () => {
        const { facilityId, owner } = await ownedFacility()
        const professionalId = await insertProfessional(facilityId)
        const email = faker.internet.exampleEmail().toLowerCase()
        await listingService.inviteProfessional({ facilityId, professionalId, email }, await listingAccessFor(owner))

        expect((await listingAccessFor(fakeUser(email, false))).professionalId).toBeNull()
    })

    it('refuses a doctor who is not linked to the clinic, and a second clinic', async () => {
        const first = await ownedFacility()
        const second = await ownedFacility()
        const professionalId = await insertProfessional(first.facilityId)
        const email = faker.internet.exampleEmail()

        expect(errorCodes(await listingService.inviteProfessional(
            { facilityId: second.facilityId, professionalId, email },
            await listingAccessFor(second.owner)
        ))).toEqual([ErrorCode.PROFESSIONAL_NOT_AT_FACILITY])

        await db.insertInto('hps_facilities').values({ hps_id: professionalId, facilities_id: second.facilityId }).execute()
        await listingService.inviteProfessional(
            { facilityId: first.facilityId, professionalId, email },
            await listingAccessFor(first.owner)
        )
        expect(errorCodes(await listingService.inviteProfessional(
            { facilityId: second.facilityId, professionalId, email },
            await listingAccessFor(second.owner)
        ))).toEqual([ErrorCode.PROFESSIONAL_ALREADY_INVITED])
    })

    it('saves the doctor\'s own fields at once and sends the license to a moderator', async () => {
        const { facilityId, owner } = await ownedFacility()
        const professionalId = await insertProfessional(facilityId)
        const doctor = fakeUser()
        await listingService.inviteProfessional(
            { facilityId, professionalId, email: doctor.email },
            await listingAccessFor(owner)
        )
        const access = await listingAccessFor(doctor)

        const updated = await professionalService.updateMyProfessionalProfile({
            spokenLanguages: [Locale.EnUs, Locale.JaJp],
            specialties: [Specialty.Dermatology],
            additionalInfoForPatients: faker.lorem.sentence()
        }, access)
        expect(updated.errors).toBeUndefined()
        const row = await db.selectFrom('hps').select(['spoken_languages', 'specialties'])
            .where('id', '=', professionalId).executeTakeFirstOrThrow()
        expect(row.spoken_languages).toEqual([Locale.EnUs, Locale.JaJp])
        expect(row.specialties).toEqual([Specialty.Dermatology])

        // Full-width digits from a Japanese keyboard are accepted.
        const submitted = await professionalService.submitMyLicense(
            { registrationNumber: '１２３４５６', registrationYear: 2010 },
            access
        )
        expect(submitted.data.licenseStatus).toBe(ProfessionalLicenseStatus.Pending)
        expect(errorCodes(await professionalService.submitMyLicense(
            { registrationNumber: '123456', registrationYear: 2010 },
            access
        ))).toEqual([ErrorCode.LICENSE_ALREADY_SUBMITTED])

        const check = (await professionalService.listProfessionalLicenseChecks())
            .find(entry => entry.professionalId === professionalId)
        expect(check).toMatchObject({ registrationNumber: '123456', registrationYear: 2010 })
        await professionalService.decideProfessionalLicense({ accountId: check?.accountId ?? '', verified: true }, MODERATOR)
        expect((await professionalService.getMyProfessionalProfile(access))?.licenseStatus)
            .toBe(ProfessionalLicenseStatus.Verified)
    })

    it('refuses a license number that is not 1 to 6 digits, and a future year', async () => {
        const { facilityId, owner } = await ownedFacility()
        const professionalId = await insertProfessional(facilityId)
        const doctor = fakeUser()
        await listingService.inviteProfessional(
            { facilityId, professionalId, email: doctor.email },
            await listingAccessFor(owner)
        )
        const access = await listingAccessFor(doctor)

        expect(errorCodes(await professionalService.submitMyLicense(
            { registrationNumber: '1234567', registrationYear: 2010 },
            access
        ))).toEqual([ErrorCode.INVALID_INPUT])
        expect(errorCodes(await professionalService.submitMyLicense(
            { registrationNumber: '12345', registrationYear: new Date().getUTCFullYear() + 1 },
            access
        ))).toEqual([ErrorCode.INVALID_INPUT])
    })

    it('refuses profile edits from someone without a doctor account', async () => {
        const access = await listingAccessFor(fakeUser())

        expect(errorCodes(await professionalService.updateMyProfessionalProfile({
            spokenLanguages: [],
            specialties: []
        }, access))).toEqual([ErrorCode.FORBIDDEN])
    })
})

describe('listing purge', () => {
    it('deletes a decided claim\'s document after 90 days and clears a decided license after 30', async () => {
        const facilityId = await insertFacility({ published: true })
        const claimId = await submittedClaim(facilityId, fakeUser())
        await claimService.decideListingClaim({ claimId, approve: false, note: faker.lorem.sentence() }, MODERATOR)
        const { facilityId: ownedId, owner } = await ownedFacility()
        const professionalId = await insertProfessional(ownedId)
        const doctor = fakeUser()
        await listingService.inviteProfessional(
            { facilityId: ownedId, professionalId, email: doctor.email },
            await listingAccessFor(owner)
        )
        const doctorAccess = await listingAccessFor(doctor)
        await professionalService.submitMyLicense({ registrationNumber: '4321', registrationYear: 2001 }, doctorAccess)
        const [check] = (await professionalService.listProfessionalLicenseChecks())
            .filter(entry => entry.professionalId === professionalId)
        await professionalService.decideProfessionalLicense({ accountId: check?.accountId ?? '', verified: true }, MODERATOR)

        // A run today keeps both.
        await purgeListingData({ write: true })
        const kept = await db.selectFrom('listing_claims').select('document_object_key').where('id', '=', claimId)
            .executeTakeFirstOrThrow()
        expect(kept.document_object_key).not.toBeNull()

        const later = new Date(Date.now() + 91 * 24 * 60 * 60 * 1000)
        await purgeListingData({ write: true, now: later })

        const claim = await db.selectFrom('listing_claims').select('document_object_key').where('id', '=', claimId)
            .executeTakeFirstOrThrow()
        expect(claim.document_object_key).toBeNull()
        const account = await db.selectFrom('professional_accounts').select(['license_number', 'license_status'])
            .where('hps_id', '=', professionalId).executeTakeFirstOrThrow()
        expect(account).toEqual({ license_number: null, license_status: 'verified' })
    })

    it('deletes a decided change request after 2 years and keeps a pending one', async () => {
        const { facilityId, owner } = await ownedFacility()
        const access = await listingAccessFor(owner)
        const sent = await listingService.requestListingChange({ facilityId, nameEn: 'Renamed Clinic' }, access)
        expect(sent.errors).toBeUndefined()
        await changeRequests.decideChangeRequest(
            { requestId: sent.data.id, approve: false, note: faker.lorem.sentence() },
            MODERATOR
        )
        const pending = await listingService.requestListingChange({ facilityId, nameEn: 'Renamed Again' }, access)
        expect(pending.errors).toBeUndefined()

        const later = new Date(Date.now() + 731 * 24 * 60 * 60 * 1000)
        await purgeListingData({ write: true, now: later })

        const left = await db.selectFrom('listing_change_requests').select('id')
            .where('id', 'in', [sent.data.id, pending.data.id]).execute()
        expect(left.map(row => row.id)).toEqual([pending.data.id])
    })
})
