import { isNavigationFailure, NavigationFailureType, type Router } from 'vue-router'
import { ModerationScreen } from '~/stores/moderationScreenStore'
import {
    SelectedModerationListView,
    useModerationSubmissionsStore
} from '~/stores/moderationSubmissionsStore'
import { useModerationSubmissionUnsavedStore } from '~/stores/moderationSubmissionUnsavedStore'
import type { ServerError } from '@findadoc/web-base/typedefs/serverResponse'
import {
    facilityPath,
    healthcareProfessionalPath,
    moderationListPath,
    submissionPath,
    type ModerationSection
} from '~/utils/moderationRoutes'

/**
 * True when the server refused the request, or the request never completed.
 * `hasErrors` covers a failure whose `errors` list was left empty.
 */
export function hasServerErrors(
    response: { errors?: ServerError[], hasErrors?: boolean } | undefined
): boolean {
    if (response === undefined) return false
    if (response.hasErrors === true) return true
    return (response.errors?.length ?? 0) > 0
}

export function moderationSectionForScreen(activeScreen: ModerationScreen): ModerationSection {
    switch (activeScreen) {
        case ModerationScreen.EditFacility:
        case ModerationScreen.CreateFacility:
            return 'facilities'
        case ModerationScreen.EditHealthcareProfessional:
        case ModerationScreen.CreateHealthcareProfessional:
            return 'healthcare-professionals'
        case ModerationScreen.ClinicAccount:
            return 'clinics'
        default:
            return 'submissions'
    }
}

function syncModerationListView(view: ModerationSection) {
    const moderationSubmissionsStore = useModerationSubmissionsStore()
    switch (view) {
        case 'facilities':
            moderationSubmissionsStore.setSelectedModerationListViewChosen(SelectedModerationListView.Facilities)
            break
        case 'healthcare-professionals':
            moderationSubmissionsStore.setSelectedModerationListViewChosen(
                SelectedModerationListView.HealthcareProfessionals
            )
            break
        case 'clinics':
            moderationSubmissionsStore.setSelectedModerationListViewChosen(SelectedModerationListView.ClinicAccounts)
            break
        default:
            moderationSubmissionsStore.setSelectedModerationListViewChosen(SelectedModerationListView.Submissions)
    }
}

/** Clears router-guard blockers so programmatic navigation can complete. */
export function clearModerationNavigationBlockers() {
    const { $unsavedChangesRegistry } = useNuxtApp()
    $unsavedChangesRegistry?.clearAll?.()
    useModerationSubmissionUnsavedStore().setEditSubmissionFormDirty(false)
}

/**
 * Leave an edit/create form and return to its list, on the page, search, and sort
 * the list had. Sets screen + list tab first, clears unsaved blockers, then updates the URL.
 */
export async function leaveToModerationList(
    router: Router,
    moderationScreenStore: {
        setActiveScreen: (screen: ModerationScreen) => void
        activeScreen: ModerationScreen
    },
    modalStore?: { hideModal: () => void },
    view?: ModerationSection
) {
    const targetView = view ?? moderationSectionForScreen(moderationScreenStore.activeScreen)

    syncModerationListView(targetView)
    clearModerationNavigationBlockers()
    moderationScreenStore.setActiveScreen(ModerationScreen.List)
    modalStore?.hideModal()

    // The page, search, and sort the list had when the form was opened.
    const listQuery = useModerationSubmissionsStore().listQueries[targetView] ?? {}
    const navigationResult = await router.push({
        path: moderationListPath(targetView),
        query: listQuery
    })
    if (isNavigationFailure(navigationResult)
      && !isNavigationFailure(navigationResult, NavigationFailureType.duplicated)) {
        return
    }
}

/** Opens another submission from a submission screen, without the unsaved-changes prompt. */
export async function openSubmissionForReview(
    router: Router,
    submissionId: string,
    modalStore?: { hideModal: () => void }
) {
    clearModerationNavigationBlockers()
    modalStore?.hideModal()
    await router.push(submissionPath(submissionId))
}

/** The edit page of a facility. */
export function moderationFacilityPath(facilityId: string): string {
    return facilityPath(facilityId)
}

/** The edit page of a healthcare professional. */
export function moderationHealthcareProfessionalPath(professionalId: string): string {
    return healthcareProfessionalPath(professionalId)
}

export async function leaveToAppHome(
    router: Router,
    moderationScreenStore: { setActiveScreen: (screen: ModerationScreen) => void },
    modalStore?: { hideModal: () => void }
) {
    clearModerationNavigationBlockers()
    moderationScreenStore.setActiveScreen(ModerationScreen.List)
    modalStore?.hideModal()

    const navigationResult = await router.push(
        '/'
    )
    if (isNavigationFailure(navigationResult)
      && !isNavigationFailure(navigationResult, NavigationFailureType.duplicated)) {
        return
    }
}

/** @deprecated Use leaveToModerationList */
export const exitToModerationList = leaveToModerationList

/** @deprecated Use leaveToModerationList */
export const navigateToModerationList = leaveToModerationList

/** @deprecated Use leaveToAppHome */
export const navigateToAppHome = leaveToAppHome
