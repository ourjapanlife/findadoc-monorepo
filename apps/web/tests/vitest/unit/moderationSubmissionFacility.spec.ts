import { describe, expect, it } from 'vitest'
import { SubmissionKind, type Submission } from '@findadoc/graphql'
import {
    hiddenFacilityNamesToKeep,
    initialSubmissionFacilityIds,
    submissionNewFacilityNames
} from '~/utils/moderationSubmissionFacility'

const FACILITY_ID = '00000000-0000-4000-8000-000000000001'
const OTHER_ID = '00000000-0000-4000-8000-000000000002'

function listing(fields: Partial<Submission>): Submission {
    return { kind: SubmissionKind.Listing, facilityId: FACILITY_ID, healthcareProfessionals: [], ...fields } as Submission
}

describe('initialSubmissionFacilityIds', () => {
    it('links the submitter-picked facility when there is no professional draft', () => {
        expect(initialSubmissionFacilityIds(listing({}), null)).toEqual([FACILITY_ID])
    })

    it('links the facility of a reopened listing whose professional draft lists none', () => {
        const reopened = listing({
            healthcareProfessionals: [{ names: [], facilityIds: [] }] as unknown as Submission['healthcareProfessionals']
        })

        expect(initialSubmissionFacilityIds(reopened, null)).toEqual([FACILITY_ID])
    })

    it('keeps the facilities the professional draft already lists', () => {
        const drafted = listing({
            healthcareProfessionals: [{ names: [], facilityIds: [OTHER_ID] }] as unknown as Submission['healthcareProfessionals']
        })

        expect(initialSubmissionFacilityIds(drafted, null)).toEqual([OTHER_ID])
    })

    it('does not bring back an unlinked facility when the form refills itself', () => {
        expect(initialSubmissionFacilityIds(listing({}), [])).toEqual([])
    })

    it('keeps a still-linked facility when the form refills, even if its record did not load', () => {
        expect(initialSubmissionFacilityIds(listing({}), [FACILITY_ID])).toEqual([FACILITY_ID])
    })

    it('never links the reported facility of a correction', () => {
        expect(initialSubmissionFacilityIds(listing({ kind: SubmissionKind.Correction }), null)).toEqual([])
    })
})

describe('submissionNewFacilityNames', () => {
    const typed = { nameEn: 'Sakura Clinic', nameJa: 'さくらクリニック' }

    it('saves the new-facility name when no facility is linked', () => {
        expect(submissionNewFacilityNames(typed, false)).toEqual(typed)
    })

    it('does not save a hidden new-facility name once a facility is linked', () => {
        expect(submissionNewFacilityNames(typed, true)).toEqual({ nameEn: '', nameJa: '' })
    })
})

describe('hiddenFacilityNamesToKeep', () => {
    const typed = { nameEn: 'Sakura Clinic', nameJa: 'さくらクリニック' }

    it('keeps the typed name through a linked save, so unlinking afterwards still shows it', () => {
        const sent = submissionNewFacilityNames(typed, true)
        const kept = hiddenFacilityNamesToKeep(typed, true)

        expect(sent).toEqual({ nameEn: '', nameJa: '' })
        expect(kept).toEqual(typed)
    })

    it('lets the refill load the saved name when no facility is linked', () => {
        expect(hiddenFacilityNamesToKeep(typed, false)).toBeNull()
    })
})
