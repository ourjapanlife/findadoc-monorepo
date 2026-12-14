import { describe, expect, test } from 'vitest'
import request from 'supertest'
import { faker } from '@faker-js/faker'
import { FIELD_LIMITS, isValidWebsite } from '@findadoc/utils'
import { Degree, type CreateSubmissionInput, type Submission } from '@findadoc/graphql'
import { ErrorCode, type Error } from '../src/result.js'
import { generateRandomCreateSubmissionInput, generateRandomUpdateSubmissionInput } from '../src/fakeData/fakeSubmissions.js'
import { generateRandomCreateHealthcareProfessionalInput } from '../src/fakeData/fakeHealthcareProfessionals.js'
import { validateCreateSubmissionInputs, validateUpdateSubmissionInput } from '../src/validation/validateSubmissions.js'
import { gqlApiUrl, sharedFacilityIds } from './testSetup.test.js'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import * as facilityService from '../src/services/facilityService.js'
import * as facilityVisibilityService from '../src/services/facilityVisibilityService.js'
import * as healthcareProfessionalService from '../src/services/healthcareProfessionalService.js'
import * as archiveService from '../src/services/archiveService.js'
import * as submissionService from '../src/services/submissionService.js'
import { db } from '../src/kyselyClient.js'

const MODERATOR = 'test|moderator'

/** A facility in the public directory. */
async function publicFacilityId(): Promise<string> {
    const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), MODERATOR)
    expect(created.hasErrors).toBe(false)
    return created.data.id
}

/** A facility a moderator hid from the public directory. */
async function hiddenFacilityId(): Promise<string> {
    const created = await facilityService.createFacility(generateRandomCreateFacilityInput(), MODERATOR)
    expect(created.hasErrors).toBe(false)
    const hidden = await facilityVisibilityService.hideFacility(created.data.id, faker.lorem.sentence(), MODERATOR)
    expect(hidden.hasErrors).toBe(false)
    return created.data.id
}

/** A professional in the directory, linked to one facility. */
async function professionalId(facilityId: string): Promise<string> {
    const created = await healthcareProfessionalService.createHealthcareProfessional(
        generateRandomCreateHealthcareProfessionalInput({ facilityIds: [facilityId] }),
        MODERATOR
    )
    expect(created.hasErrors).toBe(false)
    return created.data.id
}

const createSubmissionMutation = `mutation test_createSubmissionFacility($input: CreateSubmissionInput!) {
    createSubmission(input: $input) {
        id
        googleMapsUrl
        facilityId
    }
}`

const updateSubmissionMutation = `mutation test_updateSubmissionFacility($id: ID!, $input: UpdateSubmissionInput!) {
    updateSubmission(id: $id, input: $input) {
        id
        facilityId
        healthcareProfessionalId
        isApproved
    }
}`

const facilityProfessionalsQuery = `query test_facilityProfessionals($id: ID!) {
    facility(id: $id) {
        id
        healthcareProfessionalIds
    }
}`

/** A new doctor submission without a Maps link. */
function submissionWithoutMapsUrl(fields: Partial<CreateSubmissionInput>): CreateSubmissionInput {
    return { ...generateRandomCreateSubmissionInput(), googleMapsUrl: undefined, ...fields }
}

async function createSubmission(input: CreateSubmissionInput) {
    return request(gqlApiUrl).post('').send({ query: createSubmissionMutation, variables: { input } })
}

function errorsOf(body: { errors?: { extensions: { errors: Error[] } }[] }): Error[] {
    return body.errors?.[0]?.extensions.errors ?? []
}

describe('createSubmission facility choice', () => {
    test('saves a directory facility without a Maps link', async () => {
        const facilityId = sharedFacilityIds[0]
        const response = await createSubmission(submissionWithoutMapsUrl({ facilityId }))

        expect(response.body.errors).toBeUndefined()
        const created = response.body.data.createSubmission as Submission
        expect(created.facilityId).toBe(facilityId)
        expect(created.googleMapsUrl).toBe('')
    })

    test('refuses a submission that names no facility', async () => {
        const response = await createSubmission(submissionWithoutMapsUrl({}))

        expect(errorsOf(response.body)).toContainEqual(expect.objectContaining({
            field: 'facility',
            errorCode: ErrorCode.SUBMISSION_FACILITY_REQUIRED
        }))
    })

    test('refuses a facility that is not in the directory', async () => {
        const response = await createSubmission(submissionWithoutMapsUrl({ facilityId: faker.string.uuid() }))

        expect(errorsOf(response.body)).toContainEqual(expect.objectContaining({
            field: 'facilityId',
            errorCode: ErrorCode.NOT_FOUND
        }))
    })
})

const onlineClinicSubmissionQuery = `query test_onlineClinicSubmission($id: ID!) {
    submission(id: $id) {
        id
        googleMapsUrl
        facilityId
        facility {
            online
            contact { website googleMapsUrl address { postalCode } }
        }
    }
}`

describe('createSubmission with an online-only clinic', () => {
    test('saves the website on a draft facility marked online', async () => {
        const website = faker.internet.url({ protocol: 'https' })
        const response = await createSubmission(submissionWithoutMapsUrl({ onlineClinicWebsite: website }))

        expect(response.body.errors).toBeUndefined()
        const created = response.body.data.createSubmission as Submission
        expect(created.facilityId).toBeNull()
        const read = await request(gqlApiUrl).post('')
            .send({ query: onlineClinicSubmissionQuery, variables: { id: created.id } })
        expect(read.body.errors).toBeUndefined()
        const stored = read.body.data.submission as Submission
        expect(stored.googleMapsUrl).toBe('')
        expect(stored.facility?.online).toBe(true)
        expect(stored.facility?.contact?.website).toBe(website)
        expect(stored.facility?.contact?.address).toBeNull()
    })

    test('refuses an online clinic sent with a Maps link', async () => {
        const response = await createSubmission({
            ...generateRandomCreateSubmissionInput(),
            onlineClinicWebsite: faker.internet.url({ protocol: 'https' })
        })

        expect(errorsOf(response.body)).toContainEqual(expect.objectContaining({
            field: 'onlineClinicWebsite',
            errorCode: ErrorCode.SUBMISSION_ONLINE_CLINIC_CONFLICT
        }))
    })

    test('refuses an online clinic sent with a directory facility', async () => {
        const response = await createSubmission(submissionWithoutMapsUrl({
            facilityId: sharedFacilityIds[0],
            onlineClinicWebsite: faker.internet.url({ protocol: 'https' })
        }))

        expect(errorsOf(response.body)).toContainEqual(expect.objectContaining({
            field: 'onlineClinicWebsite',
            errorCode: ErrorCode.SUBMISSION_ONLINE_CLINIC_CONFLICT
        }))
    })

    test.each([
        'http://online-clinic.example.jp',
        'javascript:alert(1)',
        'https://user:secret@online-clinic.example.jp',
        'online-clinic',
        'https:online-clinic.example.jp'
    ])('refuses a website that is not a plain https link: %s', website => {
        const result = validateCreateSubmissionInputs(submissionWithoutMapsUrl({ onlineClinicWebsite: website }))

        expect(result.errors).toContainEqual(expect.objectContaining({
            field: 'onlineClinicWebsite',
            errorCode: ErrorCode.INVALID_WEBSITE
        }))
    })

    test.each([
        'https://clinic.example.jp/Online',
        'https://online-clinic.example.jp/%E8%A8%BA%E7%99%82',
        'https://online-clinic.example.jp?lang=en',
        'https://online-clinic.example.jp:8443',
        'HTTPS://Online-Clinic.example.jp'
    ])('accepts an https website the facility check also saves: %s', website => {
        const result = validateCreateSubmissionInputs(submissionWithoutMapsUrl({ onlineClinicWebsite: website }))

        expect(result.errors ?? []).not.toContainEqual(expect.objectContaining({ field: 'onlineClinicWebsite' }))
        expect(isValidWebsite(website)).toBe(true)
    })

    test('keeps an untouched online draft saveable and refuses to approve it without clinic names', async () => {
        const created = await submissionService.createSubmission(
            submissionWithoutMapsUrl({ onlineClinicWebsite: faker.internet.url({ protocol: 'https' }) }),
            MODERATOR
        )
        expect(created.hasErrors).toBe(false)
        const professionalDetails = {
            ...generateRandomUpdateSubmissionInput(),
            facility: undefined,
            googleMapsUrl: undefined
        }
        const saved = await submissionService.updateSubmission(created.data.id, professionalDetails, MODERATOR)
        expect(saved.hasErrors).toBe(false)

        const approved = await submissionService.updateSubmission(created.data.id, { isApproved: true }, MODERATOR)

        expect(approved.errors).toEqual([
            { field: 'nameEn', errorCode: ErrorCode.REQUIRED, httpStatus: 400 },
            { field: 'nameJa', errorCode: ErrorCode.REQUIRED, httpStatus: 400 }
        ])
    })

    test('refuses a website longer than the website limit', () => {
        const website = `https://online-clinic.example.jp/${'a'.repeat(FIELD_LIMITS.website)}`
        const result = validateCreateSubmissionInputs(submissionWithoutMapsUrl({ onlineClinicWebsite: website }))

        expect(result.errors).toContainEqual(expect.objectContaining({
            field: 'onlineClinicWebsite',
            errorCode: ErrorCode.INVALID_LENGTH_TOO_LONG
        }))
    })
})

describe('hidden facilities', () => {
    test('refuses a visitor submission that names a hidden facility', async () => {
        const response = await createSubmission(submissionWithoutMapsUrl({ facilityId: await hiddenFacilityId() }))

        expect(errorsOf(response.body)).toContainEqual(expect.objectContaining({
            field: 'facilityId',
            errorCode: ErrorCode.NOT_FOUND
        }))
    })

    test('lets a moderator approve a listing linked to a hidden facility', async () => {
        const facilityId = await hiddenFacilityId()
        const created = await createSubmission(generateRandomCreateSubmissionInput())
        const submissionId = (created.body.data.createSubmission as Submission).id
        const update = (input: Record<string, unknown>) => request(gqlApiUrl).post('')
            .send({ query: updateSubmissionMutation, variables: { id: submissionId, input } })

        const professional = { ...generateRandomCreateHealthcareProfessionalInput(), facilityIds: [facilityId] }
        expect((await update({ healthcareProfessionals: [professional] })).body.errors).toBeUndefined()
        const approved = await update({ isApproved: true })

        expect(approved.body.errors).toBeUndefined()
        expect(approved.body.data.updateSubmission.facilityId).toBe(facilityId)
    })
})

describe('approveSubmission with a directory facility', () => {
    test('links the new professional to the picked facility instead of creating one', async () => {
        const facilityId = sharedFacilityIds[0]
        const created = await createSubmission(submissionWithoutMapsUrl({ facilityId }))
        const submissionId = (created.body.data.createSubmission as Submission).id

        const before = await request(gqlApiUrl).post('')
            .send({ query: facilityProfessionalsQuery, variables: { id: facilityId } })
        const professionalsBefore = before.body.data.facility.healthcareProfessionalIds as string[]

        const professional = { ...generateRandomCreateHealthcareProfessionalInput(), facilityIds: [facilityId] }
        const saved = await request(gqlApiUrl).post('').send({
            query: updateSubmissionMutation,
            variables: { id: submissionId, input: { healthcareProfessionals: [professional] } }
        })
        expect(saved.body.errors).toBeUndefined()
        expect(saved.body.data.updateSubmission.facilityId).toBe(facilityId)

        const approved = await request(gqlApiUrl).post('').send({
            query: updateSubmissionMutation,
            variables: { id: submissionId, input: { isApproved: true } }
        })
        expect(approved.body.errors).toBeUndefined()
        expect(approved.body.data.updateSubmission.isApproved).toBe(true)
        expect(approved.body.data.updateSubmission.facilityId).toBe(facilityId)

        const after = await request(gqlApiUrl).post('')
            .send({ query: facilityProfessionalsQuery, variables: { id: facilityId } })
        const professionalsAfter = after.body.data.facility.healthcareProfessionalIds as string[]
        expect(professionalsAfter.length).toBe(professionalsBefore.length + 1)
    })

    test('links the professional the moderator chose and creates no new one', async () => {
        // Its own professional: one borrowed from the list can be deleted by a test running in parallel.
        const existingId = await professionalId(await publicFacilityId())
        const facilityId = sharedFacilityIds[0] ?? ''
        const created = await createSubmission(submissionWithoutMapsUrl({ facilityId }))
        const submissionId = (created.body.data.createSubmission as Submission).id
        const update = (input: Record<string, unknown>) => request(gqlApiUrl).post('')
            .send({ query: updateSubmissionMutation, variables: { id: submissionId, input } })

        const before = await request(gqlApiUrl).post('')
            .send({ query: facilityProfessionalsQuery, variables: { id: facilityId } })
        const professionalsBefore = before.body.data.facility.healthcareProfessionalIds as string[]

        // The hidden draft has no primary license: approval would refuse it if it still created one.
        const professional = generateRandomCreateHealthcareProfessionalInput()
        const saved = await update({
            facility: { ...generateRandomCreateFacilityInput(), healthcareProfessionalIds: [existingId] },
            healthcareProfessionals: [{ ...professional, degrees: [Degree.PhD], facilityIds: [facilityId] }]
        })
        expect(saved.body.errors).toBeUndefined()

        const approved = await update({ isApproved: true })

        expect(approved.body.errors).toBeUndefined()
        expect(approved.body.data.updateSubmission.facilityId).toBe(facilityId)
        expect(approved.body.data.updateSubmission.healthcareProfessionalId).toBe(existingId)
        const after = await request(gqlApiUrl).post('')
            .send({ query: facilityProfessionalsQuery, variables: { id: facilityId } })
        const professionalsAfter = after.body.data.facility.healthcareProfessionalIds as string[]
        expect(new Set(professionalsAfter)).toEqual(new Set([...professionalsBefore, existingId]))
    })

    test('refuses to approve onto a chosen professional that is not in the directory', async () => {
        const facilityId = sharedFacilityIds[0] ?? ''
        const created = await createSubmission(submissionWithoutMapsUrl({ facilityId }))
        const submissionId = (created.body.data.createSubmission as Submission).id
        const update = (input: Record<string, unknown>) => request(gqlApiUrl).post('')
            .send({ query: updateSubmissionMutation, variables: { id: submissionId, input } })

        const professional = generateRandomCreateHealthcareProfessionalInput()
        const saved = await update({
            facility: { ...generateRandomCreateFacilityInput(), healthcareProfessionalIds: [faker.string.uuid()] },
            healthcareProfessionals: [{ ...professional, facilityIds: [facilityId] }]
        })
        expect(saved.body.errors).toBeUndefined()

        const approved = await update({ isApproved: true })

        expect(errorsOf(approved.body)).toContainEqual(expect.objectContaining({
            field: 'facility.healthcareProfessionalIds',
            errorCode: ErrorCode.NOT_FOUND
        }))
    })

    test('refuses to approve onto a chosen professional that is archived', async () => {
        const facilityId = sharedFacilityIds[0] ?? ''
        const archivedId = await professionalId(facilityId)
        const archived = await archiveService.archiveHealthcareProfessional(
            archivedId, faker.lorem.sentence(), MODERATOR
        )
        expect(archived.hasErrors).toBe(false)
        const created = await createSubmission(submissionWithoutMapsUrl({ facilityId }))
        const submissionId = (created.body.data.createSubmission as Submission).id
        const update = (input: Record<string, unknown>) => request(gqlApiUrl).post('')
            .send({ query: updateSubmissionMutation, variables: { id: submissionId, input } })

        const professional = generateRandomCreateHealthcareProfessionalInput()
        const saved = await update({
            facility: { ...generateRandomCreateFacilityInput(), healthcareProfessionalIds: [archivedId] },
            healthcareProfessionals: [{ ...professional, facilityIds: [facilityId] }]
        })
        expect(saved.body.errors).toBeUndefined()

        const approved = await update({ isApproved: true })

        expect(errorsOf(approved.body)).toContainEqual(expect.objectContaining({
            field: 'facility.healthcareProfessionalIds',
            errorCode: ErrorCode.NOT_FOUND
        }))
    })

    test('links every chosen professional and records the first one', async () => {
        // A new facility, so its links are only the ones this approval writes.
        const facility = await facilityService.createFacility(generateRandomCreateFacilityInput(), MODERATOR)
        expect(facility.hasErrors).toBe(false)
        const facilityId = facility.data.id
        const otherFacilityId = sharedFacilityIds[0] ?? ''
        const firstId = await professionalId(otherFacilityId)
        const secondId = await professionalId(otherFacilityId)
        const created = await createSubmission(submissionWithoutMapsUrl({ facilityId }))
        const submissionId = (created.body.data.createSubmission as Submission).id
        const update = (input: Record<string, unknown>) => request(gqlApiUrl).post('')
            .send({ query: updateSubmissionMutation, variables: { id: submissionId, input } })

        const professional = generateRandomCreateHealthcareProfessionalInput()
        const saved = await update({
            facility: { ...generateRandomCreateFacilityInput(), healthcareProfessionalIds: [firstId, secondId] },
            healthcareProfessionals: [{ ...professional, facilityIds: [facilityId] }]
        })
        expect(saved.body.errors).toBeUndefined()

        const approved = await update({ isApproved: true })

        expect(approved.body.errors).toBeUndefined()
        expect(approved.body.data.updateSubmission.healthcareProfessionalId).toBe(firstId)
        const links = await db.selectFrom('hps_facilities')
            .select('hps_id')
            .where('facilities_id', '=', facilityId)
            .execute()
        expect(new Set(links.map(link => link.hps_id))).toEqual(new Set([firstId, secondId]))
    })

    test('keeps the city a moderator chose on the submission', async () => {
        const created = await createSubmission(generateRandomCreateSubmissionInput())
        const submissionId = (created.body.data.createSubmission as Submission).id
        const cityId = faker.string.uuid()

        const saved = await request(gqlApiUrl).post('').send({
            query: `mutation test_submissionCity($id: ID!, $input: UpdateSubmissionInput!) {
                updateSubmission(id: $id, input: $input) { facility { cityId } }
            }`,
            variables: { id: submissionId, input: { facility: { ...generateRandomCreateFacilityInput(), cityId } } }
        })

        expect(saved.body.errors).toBeUndefined()
        expect(saved.body.data.updateSubmission.facility.cityId).toBe(cityId)
    })

    test('keeps an approved listing read-only: no edit, no reopen, no decline', async () => {
        // Its own two public facilities: the newest in the list can be one another test hid.
        const firstFacilityId = await publicFacilityId()
        const otherFacilityId = await publicFacilityId()
        const created = await createSubmission(submissionWithoutMapsUrl({ facilityId: firstFacilityId }))
        const submissionId = (created.body.data.createSubmission as Submission).id
        const update = (input: Record<string, unknown>) => request(gqlApiUrl).post('')
            .send({ query: updateSubmissionMutation, variables: { id: submissionId, input } })

        const professional = generateRandomCreateHealthcareProfessionalInput()
        await update({ healthcareProfessionals: [{ ...professional, facilityIds: [firstFacilityId] }] })
        const approved = await update({ isApproved: true })
        expect(approved.body.errors).toBeUndefined()
        expect(approved.body.data.updateSubmission.healthcareProfessionalId).toEqual(expect.any(String))

        const attempts = [
            { healthcareProfessionals: [{ ...professional, facilityIds: [otherFacilityId] }] },
            { notes: faker.lorem.sentence() },
            { isUnderReview: true },
            { isRejected: true }
        ]
        for (const input of attempts) {
            expect(errorsOf((await update(input)).body)).toContainEqual(expect.objectContaining({
                errorCode: ErrorCode.SUBMISSION_ALREADY_APPROVED
            }))
        }
    })

    test('lets a moderator unlink the facility the submitter picked', async () => {
        const created = await createSubmission(submissionWithoutMapsUrl({ facilityId: sharedFacilityIds[0] }))
        const submissionId = (created.body.data.createSubmission as Submission).id

        const professional = { ...generateRandomCreateHealthcareProfessionalInput(), facilityIds: [] }
        const saved = await request(gqlApiUrl).post('').send({
            query: updateSubmissionMutation,
            variables: { id: submissionId, input: { healthcareProfessionals: [professional] } }
        })

        expect(saved.body.errors).toBeUndefined()
        expect(saved.body.data.updateSubmission.facilityId).toBeNull()
    })
})

describe('validateCreateSubmissionInputs facility fields', () => {
    test('refuses a facility id that is not a uuid', () => {
        const result = validateCreateSubmissionInputs(submissionWithoutMapsUrl({ facilityId: 'not-an-id' }))

        expect(result.errors).toContainEqual(expect.objectContaining({
            field: 'facilityId',
            errorCode: ErrorCode.INVALID_ID
        }))
    })

    test('answers MAX_LIMIT, not INVALID_ID, for more than 100 linked facilities', () => {
        const professional = {
            ...generateRandomCreateHealthcareProfessionalInput(),
            facilityIds: Array.from({ length: 101 }, () => faker.string.uuid())
        }
        const result = validateUpdateSubmissionInput({ healthcareProfessionals: [professional] })

        expect(result.errors).toContainEqual(expect.objectContaining({
            field: 'healthcareProfessionals[0].facilityIds',
            errorCode: ErrorCode.MAX_LIMIT
        }))
        expect(result.errors?.some(error => error.errorCode === ErrorCode.INVALID_ID)).toBe(false)
    })

    test('refuses a chosen professional id that is not a uuid', () => {
        const result = validateUpdateSubmissionInput({
            facility: { ...generateRandomCreateFacilityInput(), healthcareProfessionalIds: ['not-an-id'] }
        })

        expect(result.errors).toContainEqual(expect.objectContaining({
            field: 'facility.healthcareProfessionalIds',
            errorCode: ErrorCode.INVALID_ID
        }))
    })

    test('refuses a facility city id that is not a uuid', () => {
        const result = validateUpdateSubmissionInput({
            facility: { ...generateRandomCreateFacilityInput(), cityId: 'minato' }
        })

        expect(result.errors).toContainEqual(expect.objectContaining({
            field: 'facility.cityId',
            errorCode: ErrorCode.INVALID_ID
        }))
    })

    test('accepts an explicit null Maps link when a directory facility is picked', () => {
        const result = validateCreateSubmissionInputs(
            submissionWithoutMapsUrl({ facilityId: faker.string.uuid(), googleMapsUrl: null })
        )

        expect(result.hasErrors).toBe(false)
    })

    test('still refuses a null Maps link with no directory facility', () => {
        const result = validateCreateSubmissionInputs(submissionWithoutMapsUrl({ googleMapsUrl: null }))

        expect(result.hasErrors).toBe(true)
    })

    test('accepts a Maps link alone, as before', () => {
        const result = validateCreateSubmissionInputs(generateRandomCreateSubmissionInput())

        expect(result.hasErrors).toBe(false)
    })
})

describe('validateCreateSubmissionInputs Maps link', () => {
    const accepted = [
        'https://www.google.com/maps/place/Some+Clinic/@35.66,139.73,17z',
        'https://google.co.jp/maps/search/?api=1&query=35.66,139.73',
        'https://maps.google.com/?cid=1234567890',
        'https://maps.app.goo.gl/abc123XYZ',
        'https://goo.gl/maps/abc123XYZ'
    ]

    test.each(accepted)('accepts the Google Maps link %s', url => {
        const result = validateCreateSubmissionInputs(submissionWithoutMapsUrl({ googleMapsUrl: url }))

        expect(result.hasErrors).toBe(false)
    })

    const refused = [
        'not-a-url',
        'http://www.google.com/maps/place/Some+Clinic',
        'https://example.com/maps/place/Some+Clinic',
        'https://www.google.com/search?q=clinic',
        'javascript:alert(1)'
    ]

    test.each(refused)('refuses %s as the facility', url => {
        const result = validateCreateSubmissionInputs(submissionWithoutMapsUrl({ googleMapsUrl: url }))

        expect(result.errors).toContainEqual(expect.objectContaining({
            field: 'googleMapsUrl',
            errorCode: ErrorCode.SUBMISSION_MAPS_URL_INVALID
        }))
    })

    test('refuses a bad Maps link even next to a directory facility', () => {
        const result = validateCreateSubmissionInputs(submissionWithoutMapsUrl({
            facilityId: faker.string.uuid(),
            googleMapsUrl: 'not-a-url'
        }))

        expect(result.errors).toContainEqual(expect.objectContaining({
            errorCode: ErrorCode.SUBMISSION_MAPS_URL_INVALID
        }))
    })

    test('the API refuses a submission whose only facility is a bad link', async () => {
        const response = await createSubmission(submissionWithoutMapsUrl({ googleMapsUrl: 'not-a-url' }))

        expect(errorsOf(response.body)).toContainEqual(expect.objectContaining({
            field: 'googleMapsUrl',
            errorCode: ErrorCode.SUBMISSION_MAPS_URL_INVALID
        }))
    })
})
