import { ModerationScreen } from '~/stores/moderationScreenStore'

/** The moderation lists. Each one is a top-level path: `/submissions`, `/clinics`. */
export const MODERATION_SECTION = {
    submissions: 'submissions',
    facilities: 'facilities',
    healthcareProfessionals: 'healthcare-professionals',
    clinics: 'clinics',
    claims: 'claims',
    changeRequests: 'change-requests',
    licenseChecks: 'license-checks'
} as const

/** The verification queues: listing claims, owner and doctor changes, and doctor licenses. */
export const VERIFICATION_SECTIONS = [
    MODERATION_SECTION.claims,
    MODERATION_SECTION.changeRequests,
    MODERATION_SECTION.licenseChecks
] as const

export type VerificationSection = typeof VERIFICATION_SECTIONS[number]

export function isVerificationSection(value: unknown): value is VerificationSection {
    return VERIFICATION_SECTIONS.some(section => section === value)
}

export type ModerationSection = typeof MODERATION_SECTION[keyof typeof MODERATION_SECTION]

const VIEWS: readonly string[] = Object.values(MODERATION_SECTION)

export function isModerationSection(value: unknown): value is ModerationSection {
    return typeof value === 'string' && VIEWS.includes(value)
}

/** The second segment that opens a create form instead of a record. */
export const NEW_RECORD_SEGMENT = 'new'

export const NEW_FACILITY_PATH = `/${MODERATION_SECTION.facilities}/${NEW_RECORD_SEGMENT}`
export const NEW_HEALTHCARE_PROFESSIONAL_PATH = `/${MODERATION_SECTION.healthcareProfessionals}/${NEW_RECORD_SEGMENT}`

export function moderationListPath(view: ModerationSection): string {
    return `/${view}`
}

export function submissionPath(submissionId: string): string {
    return `/${MODERATION_SECTION.submissions}/${encodeURIComponent(submissionId)}`
}

export function facilityPath(facilityId: string): string {
    return `/${MODERATION_SECTION.facilities}/${encodeURIComponent(facilityId)}`
}

/** One clinic's account: its members and add-ons. */
export function clinicAccountPath(facilityId: string): string {
    return `/${MODERATION_SECTION.clinics}/${encodeURIComponent(facilityId)}`
}

/** One listing claim, for a moderator to approve or reject. */
export function listingClaimPath(claimId: string): string {
    return `/${MODERATION_SECTION.claims}/${encodeURIComponent(claimId)}`
}

export function healthcareProfessionalPath(professionalId: string): string {
    return `/${MODERATION_SECTION.healthcareProfessionals}/${encodeURIComponent(professionalId)}`
}

export type ModerationRoute = {
    screen: ModerationScreen
    /** The list this screen belongs to, and the one a form returns to. */
    view: ModerationSection
    /** The record id on an edit screen, otherwise empty. */
    id: string
}

const EDIT_SCREEN: Partial<Record<ModerationSection, ModerationScreen>> = {
    [MODERATION_SECTION.submissions]: ModerationScreen.EditSubmission,
    [MODERATION_SECTION.facilities]: ModerationScreen.EditFacility,
    [MODERATION_SECTION.healthcareProfessionals]: ModerationScreen.EditHealthcareProfessional,
    [MODERATION_SECTION.clinics]: ModerationScreen.ClinicAccount,
    [MODERATION_SECTION.claims]: ModerationScreen.ListingClaim
}

const CREATE_SCREEN: Partial<Record<ModerationSection, ModerationScreen>> = {
    [MODERATION_SECTION.facilities]: ModerationScreen.CreateFacility,
    [MODERATION_SECTION.healthcareProfessionals]: ModerationScreen.CreateHealthcareProfessional
}

/**
 * The moderation screen a path opens, or null when the path is not a moderation page.
 * `/facilities` is the list, `/facilities/new` the create form, and `/facilities/{id}` the edit form.
 * `/clinics/{facilityId}` is one clinic's account, and `/claims/{claimId}` one listing claim.
 */
export function moderationRoute(path: string): ModerationRoute | null {
    const [view, id, ...rest] = path.split('/').filter(segment => segment !== '')
    if (!isModerationSection(view) || rest.length > 0) {
        return null
    }
    if (id === undefined) {
        return { screen: ModerationScreen.List, view, id: '' }
    }

    const screen = id === NEW_RECORD_SEGMENT ? CREATE_SCREEN[view] : EDIT_SCREEN[view]
    if (screen === undefined) {
        return null
    }

    return { screen, view, id: id === NEW_RECORD_SEGMENT ? '' : decodeURIComponent(id) }
}

/** True on a create or edit form. The list query is not in that URL. */
export function isModerationFormRoute(path: string): boolean {
    const route = moderationRoute(path)
    return route !== null && route.screen !== ModerationScreen.List
}
