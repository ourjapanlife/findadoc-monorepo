import { describe, expect, it } from 'vitest'
import { ModerationScreen } from '../stores/moderationScreenStore'
import {
    clinicAccountPath,
    facilityPath,
    healthcareProfessionalPath,
    isModerationFormRoute,
    moderationRoute,
    NEW_FACILITY_PATH,
    NEW_HEALTHCARE_PROFESSIONAL_PATH,
    submissionPath
} from '../utils/moderationRoutes'

describe('moderationRoute', () => {
    it('opens each list at its own path', () => {
        expect(moderationRoute('/submissions')).toEqual({ screen: ModerationScreen.List, view: 'submissions', id: '' })
        expect(moderationRoute('/facilities/')?.view).toBe('facilities')
        expect(moderationRoute('/healthcare-professionals')?.screen).toBe(ModerationScreen.List)
        expect(moderationRoute('/clinics')?.view).toBe('clinics')
    })

    it('opens the edit form for a record id', () => {
        expect(moderationRoute(submissionPath('sub-1')))
            .toEqual({ screen: ModerationScreen.EditSubmission, view: 'submissions', id: 'sub-1' })
        expect(moderationRoute(facilityPath('fac-1'))?.screen).toBe(ModerationScreen.EditFacility)
        expect(moderationRoute(healthcareProfessionalPath('hp-1'))?.screen)
            .toBe(ModerationScreen.EditHealthcareProfessional)
    })

    it('opens the create forms at new', () => {
        expect(moderationRoute(NEW_FACILITY_PATH))
            .toEqual({ screen: ModerationScreen.CreateFacility, view: 'facilities', id: '' })
        expect(moderationRoute(NEW_HEALTHCARE_PROFESSIONAL_PATH)?.screen)
            .toBe(ModerationScreen.CreateHealthcareProfessional)
    })

    it('has no create form for submissions or clinic accounts', () => {
        expect(moderationRoute('/submissions/new')).toBeNull()
        expect(moderationRoute('/clinics/new')).toBeNull()
    })

    it('opens one clinic account from its facility id', () => {
        expect(moderationRoute(clinicAccountPath('fac-1')))
            .toEqual({ screen: ModerationScreen.ClinicAccount, view: 'clinics', id: 'fac-1' })
    })

    it('is not a moderation page for other paths', () => {
        expect(moderationRoute('/')).toBeNull()
        expect(moderationRoute('/my-page')).toBeNull()
        expect(moderationRoute('/facilities/fac-1/extra')).toBeNull()
    })

    it('keeps an id that needs escaping intact', () => {
        const id = 'a/b c'

        expect(moderationRoute(facilityPath(id))?.id).toBe(id)
    })
})

describe('isModerationFormRoute', () => {
    it('is true on a create or edit form and false on a list', () => {
        expect(isModerationFormRoute(NEW_FACILITY_PATH)).toBe(true)
        expect(isModerationFormRoute(submissionPath('sub-1'))).toBe(true)
        expect(isModerationFormRoute('/submissions')).toBe(false)
        expect(isModerationFormRoute('/elsewhere')).toBe(false)
    })
})
