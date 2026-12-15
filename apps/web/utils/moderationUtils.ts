import { isNavigationFailure, NavigationFailureType, type Router } from 'vue-router'
import { ModerationScreen } from '~/stores/moderationScreenStore'
import {
    SelectedModerationListView,
    useModerationSubmissionsStore
} from '~/stores/moderationSubmissionsStore'
import { useModerationSubmissionUnsavedStore } from '~/stores/moderationSubmissionUnsavedStore'
import type { ServerError } from '@findadoc/web-base/typedefs/serverResponse'
import { localeCodeFromPath, localizedPath, unlocalizedPath } from '@findadoc/web-base/utils/localePath'

export type ModerationDashboardView
    = 'submissions' | 'facilities' | 'healthcare-professionals' | 'clinics'

const MY_PAGE_FORM_ROUTE = /^\/(?:my-page|moderation)\/(?:edit-|create-)/

export function isMyPageFormRoute(path: string): boolean {
    return MY_PAGE_FORM_ROUTE.test(unlocalizedPath(path))
}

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

export function getModerationDashboardViewForScreen(activeScreen: ModerationScreen): ModerationDashboardView {
    switch (activeScreen) {
        case ModerationScreen.EditFacility:
        case ModerationScreen.CreateFacility:
            return 'facilities'
        case ModerationScreen.EditHealthcareProfessional:
        case ModerationScreen.CreateHealthcareProfessional:
            return 'healthcare-professionals'
        default:
            return 'submissions'
    }
}

function syncModerationListView(view: ModerationDashboardView) {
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
 * Leave an edit/create form and return to the my-page dashboard, on the page, search, and sort
 * the list had. Sets screen + list tab first, clears unsaved blockers, then updates the URL.
 */
export async function leaveToModerationDashboard(
    router: Router,
    moderationScreenStore: {
        setActiveScreen: (screen: ModerationScreen) => void
        activeScreen: ModerationScreen
    },
    modalStore?: { hideModal: () => void },
    view?: ModerationDashboardView
) {
    const targetView = view ?? getModerationDashboardViewForScreen(moderationScreenStore.activeScreen)

    syncModerationListView(targetView)
    clearModerationNavigationBlockers()
    moderationScreenStore.setActiveScreen(ModerationScreen.Dashboard)
    modalStore?.hideModal()

    // The page, search, and sort the list had when the form was opened.
    const listQuery = useModerationSubmissionsStore().dashboardListQueries[targetView] ?? {}
    const navigationResult = await router.push({
        path: localizedPath('/my-page', localeCodeFromPath(router.currentRoute.value.path)),
        query: { view: targetView, ...listQuery }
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
    await router.push(localizedPath(
        `/my-page/edit-submission/${submissionId}`,
        localeCodeFromPath(router.currentRoute.value.path)
    ))
}

/** The edit page of a facility, in the locale of the current page. */
export function moderationFacilityPath(router: Router, facilityId: string): string {
    return localizedPath(`/my-page/edit-facility/${facilityId}`, localeCodeFromPath(router.currentRoute.value.path))
}

/** The edit page of a healthcare professional, in the locale of the current page. */
export function moderationHealthcareProfessionalPath(router: Router, professionalId: string): string {
    return localizedPath(
        `/my-page/edit-healthcare-professional/${professionalId}`,
        localeCodeFromPath(router.currentRoute.value.path)
    )
}

export async function leaveToAppHome(
    router: Router,
    moderationScreenStore: { setActiveScreen: (screen: ModerationScreen) => void },
    modalStore?: { hideModal: () => void }
) {
    clearModerationNavigationBlockers()
    moderationScreenStore.setActiveScreen(ModerationScreen.Dashboard)
    modalStore?.hideModal()

    const navigationResult = await router.push(
        localizedPath('/', localeCodeFromPath(router.currentRoute.value.path))
    )
    if (isNavigationFailure(navigationResult)
      && !isNavigationFailure(navigationResult, NavigationFailureType.duplicated)) {
        return
    }
}

/** @deprecated Use leaveToModerationDashboard */
export const exitToModerationDashboard = leaveToModerationDashboard

/** @deprecated Use leaveToModerationDashboard */
export const navigateToModerationDashboard = leaveToModerationDashboard

/** @deprecated Use leaveToAppHome */
export const navigateToAppHome = leaveToAppHome
