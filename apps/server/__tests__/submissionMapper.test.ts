import { describe, expect, it } from 'vitest'
import { Locale } from '@findadoc/graphql'
import type { Selectable } from 'kysely'
import { submissionFromRow } from '../src/services/mappersEntityService.js'
import { SUBMISSION_KIND, SUBMISSION_STATUS, type SubmissionsTable } from '../src/typeDefs/kyselyTypes.js'

const row: Selectable<SubmissionsTable> = {
    id: '00000000-0000-4000-8000-000000000001',
    status: SUBMISSION_STATUS.UNDER_REVIEW,
    created_date: '2026-01-01T00:00:00.000Z',
    updated_date: '2026-01-01T00:00:00.000Z',
    hps_id: null,
    facilities_id: null,
    google_maps_url: null,
    healthcare_professional_name: null,
    spoken_languages: null,
    notes: null,
    facility_partial: {
        nameEn: 'Sample Clinic',
        nameJa: 'サンプルクリニック',
        contact: { phone: '03-0000-0000' },
        supportedLanguages: [Locale.EnUs]
    },
    healthcare_professionals_partial: [{
        names: [{ locale: Locale.EnUs, firstName: 'Ada', lastName: 'Lovelace' }],
        facilityIds: []
    }],
    firestore_id: null,
    retain_until: null,
    kind: SUBMISSION_KIND.LISTING,
    correction_reasons: null,
    correction_changes: null,
    reporter_relation: null,
    duplicate_listing_url: null
}

describe('submissionFromRow', () => {
    it('fills the stored facility input\'s missing non-null fields and leaves out input-only fields', () => {
        const { facility } = submissionFromRow(row)

        expect(facility?.contact?.googleMapsUrl).toBe('')
        expect(facility?.healthcareProfessionalIds).toEqual([])
        expect(facility).not.toHaveProperty('supportedLanguages')
    })

    it('gives a stored professional input without spoken languages an empty list', () => {
        const { healthcareProfessionals } = submissionFromRow(row)

        expect(healthcareProfessionals?.[0]?.spokenLanguages).toEqual([])
    })
})
