import { describe, expect, it } from 'vitest'
import { faker } from '@faker-js/faker'
import { Locale } from '@findadoc/graphql'
import type { Selectable } from 'kysely'
import { generateRandomCreateFacilityInput } from '../src/fakeData/fakeFacilities.js'
import { generateRandomCreateHealthcareProfessionalInput } from '../src/fakeData/fakeHealthcareProfessionals.js'
import { submissionFromRow } from '../src/services/mappersEntityService.js'
import { SUBMISSION_KIND, SUBMISSION_STATUS, type SubmissionsTable } from '../src/typeDefs/kyselyTypes.js'

// Only the fields the tests remove or add matter. The rest is random.
function storedRow(): Selectable<SubmissionsTable> {
    const facility = generateRandomCreateFacilityInput()
    const contact = { ...facility.contact }
    const professional = generateRandomCreateHealthcareProfessionalInput()

    delete contact.googleMapsUrl
    delete professional.spokenLanguages
    const date = faker.date.past().toISOString()

    return {
        id: faker.string.uuid(),
        status: SUBMISSION_STATUS.UNDER_REVIEW,
        created_date: date,
        updated_date: date,
        hps_id: null,
        facilities_id: null,
        google_maps_url: null,
        healthcare_professional_name: null,
        spoken_languages: null,
        notes: null,
        facility_partial: { ...facility, contact, supportedLanguages: [Locale.EnUs] },
        healthcare_professionals_partial: [professional],
        firestore_id: null,
        retain_until: null,
        kind: SUBMISSION_KIND.LISTING,
        correction_reasons: null,
        correction_changes: null,
        reporter_relation: null,
        duplicate_listing_url: null
    }
}

describe('submissionFromRow', () => {
    it('fills the stored facility input\'s missing non-null fields and leaves out input-only fields', () => {
        const { facility } = submissionFromRow(storedRow())

        expect(facility?.contact?.googleMapsUrl).toBe('')
        expect(facility?.healthcareProfessionalIds).toEqual([])
        expect(facility).not.toHaveProperty('supportedLanguages')
    })

    it('gives a stored professional input without spoken languages an empty list', () => {
        const { healthcareProfessionals } = submissionFromRow(storedRow())

        expect(healthcareProfessionals?.[0]?.spokenLanguages).toEqual([])
    })
})
