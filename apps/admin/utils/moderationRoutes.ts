import { ModerationScreen } from '~/stores/moderationScreenStore'

/** The moderation lists. Each one is a top-level path: `/submissions`, `/clinics`. */
export const MODERATION_VIEW = {
    submissions: 'submissions',
    facilities: 'facilities',
    healthcareProfessionals: 'healthcare-professionals',
    clinics: 'clinics'
} as const

export type ModerationDashboardView = typeof MODERATION_VIEW[keyof typeof MODERATION_VIEW]

const VIEWS: readonly string[] = Object.values(MODERATION_VIEW)

export function isModerationView(value: unknown): value is ModerationDashboardView {
    return typeof value === 'string' && VIEWS.includes(value)
}

/** The second segment that opens a create form instead of a record. */
export const NEW_RECORD_SEGMENT = 'new'

export const NEW_FACILITY_PATH = `/${MODERATION_VIEW.facilities}/${NEW_RECORD_SEGMENT}`
export const NEW_HEALTHCARE_PROFESSIONAL_PATH = `/${MODERATION_VIEW.healthcareProfessionals}/${NEW_RECORD_SEGMENT}`

export function moderationListPath(view: ModerationDashboardView): string {
    return `/${view}`
}

export function submissionPath(submissionId: string): string {
    return `/${MODERATION_VIEW.submissions}/${encodeURIComponent(submissionId)}`
}

export function facilityPath(facilityId: string): string {
    return `/${MODERATION_VIEW.facilities}/${encodeURIComponent(facilityId)}`
}

export function healthcareProfessionalPath(professionalId: string): string {
    return `/${MODERATION_VIEW.healthcareProfessionals}/${encodeURIComponent(professionalId)}`
}

export type ModerationRoute = {
    screen: ModerationScreen
    /** The list this screen belongs to, and the one a form returns to. */
    view: ModerationDashboardView
    /** The record id on an edit screen, otherwise empty. */
    id: string
}

const EDIT_SCREEN: Partial<Record<ModerationDashboardView, ModerationScreen>> = {
    [MODERATION_VIEW.submissions]: ModerationScreen.EditSubmission,
    [MODERATION_VIEW.facilities]: ModerationScreen.EditFacility,
    [MODERATION_VIEW.healthcareProfessionals]: ModerationScreen.EditHealthcareProfessional
}

const CREATE_SCREEN: Partial<Record<ModerationDashboardView, ModerationScreen>> = {
    [MODERATION_VIEW.facilities]: ModerationScreen.CreateFacility,
    [MODERATION_VIEW.healthcareProfessionals]: ModerationScreen.CreateHealthcareProfessional
}

/**
 * The moderation screen a path opens, or null when the path is not a moderation page.
 * `/facilities` is the list, `/facilities/new` the create form, and `/facilities/{id}` the edit form.
 */
export function moderationRoute(path: string): ModerationRoute | null {
    const [view, id, ...rest] = path.split('/').filter(segment => segment !== '')
    if (!isModerationView(view) || rest.length > 0) {
        return null
    }
    if (id === undefined) {
        return { screen: ModerationScreen.Dashboard, view, id: '' }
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
    return route !== null && route.screen !== ModerationScreen.Dashboard
}
