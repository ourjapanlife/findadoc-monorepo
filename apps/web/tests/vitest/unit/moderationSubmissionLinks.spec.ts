import { describe, expect, it } from 'vitest'
import {
    FACILITY_LINK_KEYS,
    FACILITY_MATCH_LINK_KEYS,
    linkNeedsConfirmation,
    sectionSnapshotWithout
} from '~/utils/moderationSubmissionLinks'

describe('sectionSnapshotWithout', () => {
    it('ignores the link list', () => {
        const before = sectionSnapshotWithout({ nameEn: 'Clinic', facilityIds: [] as string[] }, ['facilityIds'])
        const after = sectionSnapshotWithout({ nameEn: 'Clinic', facilityIds: ['a'] }, ['facilityIds'])
        expect(after).toBe(before)
    })

    it('changes when another field changes', () => {
        const before = sectionSnapshotWithout({ nameEn: 'Clinic', facilityIds: [] as string[] }, ['facilityIds'])
        const after = sectionSnapshotWithout({ nameEn: 'Clinic Two', facilityIds: [] as string[] }, ['facilityIds'])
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

describe('linking the clinic the Maps link matched', () => {
    const loaded = { nameEn: 'Clinic', googlemapsURL: '', healthcareProfessionalIds: [] as string[] }
    const needsConfirmation = (typed: typeof loaded, ignoredKeys: readonly (keyof typeof loaded)[]) =>
        linkNeedsConfirmation(0, 1, sectionSnapshotWithout(typed, ignoredKeys), sectionSnapshotWithout(loaded, ignoredKeys))

    it('does not ask when only the Maps URL that found the match changed', () => {
        const typed = { ...loaded, googlemapsURL: 'https://maps.app.goo.gl/fake' }
        expect(needsConfirmation(typed, FACILITY_MATCH_LINK_KEYS)).toBe(false)
    })

    it('still asks when other new-clinic details changed', () => {
        const typed = { ...loaded, nameEn: 'New Clinic', googlemapsURL: 'https://maps.app.goo.gl/fake' }
        expect(needsConfirmation(typed, FACILITY_MATCH_LINK_KEYS)).toBe(true)
    })

    it('counts a changed Maps URL as an edit when a clinic is picked from the list', () => {
        const typed = { ...loaded, googlemapsURL: 'https://maps.app.goo.gl/fake' }
        expect(needsConfirmation(typed, FACILITY_LINK_KEYS)).toBe(true)
    })
})
