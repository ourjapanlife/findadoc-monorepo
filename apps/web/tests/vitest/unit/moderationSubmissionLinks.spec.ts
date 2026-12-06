import { describe, expect, it } from 'vitest'
import { linkNeedsConfirmation, sectionSnapshotWithoutLinks } from '~/utils/moderationSubmissionLinks'

describe('sectionSnapshotWithoutLinks', () => {
    it('ignores the link list', () => {
        const before = sectionSnapshotWithoutLinks({ nameEn: 'Clinic', facilityIds: [] as string[] }, 'facilityIds')
        const after = sectionSnapshotWithoutLinks({ nameEn: 'Clinic', facilityIds: ['a'] }, 'facilityIds')
        expect(after).toBe(before)
    })

    it('changes when another field changes', () => {
        const before = sectionSnapshotWithoutLinks({ nameEn: 'Clinic', facilityIds: [] as string[] }, 'facilityIds')
        const after = sectionSnapshotWithoutLinks({ nameEn: 'Clinic Two', facilityIds: [] as string[] }, 'facilityIds')
        expect(after).not.toBe(before)
    })
})

describe('linkNeedsConfirmation', () => {
    it('asks before the first link hides edited new-record details', () => {
        expect(linkNeedsConfirmation(0, 1, 'edited', 'loaded')).toBe(true)
    })

    it('does not ask when the section has no edits', () => {
        expect(linkNeedsConfirmation(0, 1, 'loaded', 'loaded')).toBe(false)
    })

    it('does not ask for a second link, since the section is already hidden', () => {
        expect(linkNeedsConfirmation(1, 2, 'edited', 'loaded')).toBe(false)
    })

    it('does not ask when a link is removed, since nothing is discarded', () => {
        expect(linkNeedsConfirmation(1, 0, 'edited', 'loaded')).toBe(false)
    })

    it('does not ask before the form has loaded', () => {
        expect(linkNeedsConfirmation(0, 1, 'edited', null)).toBe(false)
    })
})
