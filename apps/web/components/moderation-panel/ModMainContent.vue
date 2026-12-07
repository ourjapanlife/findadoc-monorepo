<template>
    <div class="flex flex-col md:h-full md:min-h-0 md:overflow-hidden">
        <div
            v-if="moderationScreenStore.dashboardScreenIsActive()"
            class="flex flex-col md:h-full md:min-h-0"
        >
            <MyPageSettingsContent v-if="isSettingsView" />
            <ModClinicAccounts v-else-if="isClinicAccountsView" />
            <ModListContainer v-else />
        </div>
        <div
            v-if="moderationScreenStore.editSubmissionScreenIsActive()"
            class="overflow-y-auto md:h-full"
        >
            <form class="p-4 md:h-full md:overflow-y-auto">
                <ModCorrectionReview v-if="selectedSubmissionIsCorrection" />
                <template v-else-if="selectedSubmissionChecked && selectedSubmissionLoaded">
                    <ModFormErrorSummary />
                    <ModEditSubmissionForm />
                </template>
                <ModRecordNotFound v-else-if="selectedSubmissionChecked" />
            </form>
        </div>
        <div
            v-if="moderationScreenStore.createFacilityScreenIsActive()"
            class="overflow-y-auto md:h-full"
        >
            <form
                class="p-4 md:h-full md:overflow-y-auto"
            >
                <ModFormErrorSummary />
                <ModCreateFacilitySection />
            </form>
        </div>
        <div
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            class="overflow-y-auto md:h-full"
        >
            <form class="p-4 md:h-full md:overflow-y-auto">
                <ModFormErrorSummary />
                <ModEditFacilitySection />
            </form>
        </div>
        <div
            v-if="moderationScreenStore.editHealthcareProfessionalScreenIsActive()"
            class="overflow-y-auto md:h-full"
        >
            <form
                class="p-4 md:h-full md:overflow-y-auto"
            >
                <ModFormErrorSummary />
                <ModEditHealthcareProfessionalSection />
            </form>
        </div>
        <div
            v-if="moderationScreenStore.createHealthcareProfessionalScreenIsActive()"
            class="overflow-y-auto md:h-full"
        >
            <form
                class="p-4 md:h-full md:overflow-y-auto"
            >
                <ModFormErrorSummary />
                <ModCreateHealthcareProfessionalSection />
            </form>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useModerationScreenStore, ModerationScreen } from '~/stores/moderationScreenStore'
import { SelectedModerationListView, useModerationSubmissionsStore } from '~/stores/moderationSubmissionsStore'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { isModerationSettingsView } from '~/utils/moderationView'
import { isCorrection } from '~/utils/moderationSubmissionStatus'

const route = useRoute()

const moderationScreenStore = useModerationScreenStore()
const moderationSubmissionsStore = useModerationSubmissionsStore()
const facilitiesStore = useFacilitiesStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()

const routePathForModerationScreen = computed(() => route.path as string)
const selectedIdFromModSubmissionList = computed(() => route.params.id as string)
const selectedViewQuery = computed(() => {
    const view = route.query.view
    return typeof view === 'string' ? view : ''
})
const isSettingsView = computed(() => isModerationSettingsView(selectedViewQuery.value))
const isClinicAccountsView = computed(() => selectedViewQuery.value === 'clinics')

// A visitor correction opens the before → after review, a listing opens the edit form (#22).
// The kind is known only once the submission is loaded, so neither screen mounts before that.
const selectedSubmissionChecked = ref(false)
const selectedSubmissionIsCorrection = computed(() => selectedSubmissionChecked.value
  && moderationSubmissionsStore.selectedSubmissionData !== undefined
  && isCorrection(moderationSubmissionsStore.selectedSubmissionData))

// A submission that did not load shows not-found. An empty form could be saved over it.
const selectedSubmissionLoaded = computed(() =>
    moderationSubmissionsStore.selectedSubmissionData?.id === moderationSubmissionsStore.selectedSubmissionId)

// Two quick clicks start two loads. Only the last one may mark the screen as loaded.
let submissionLoads = 0

async function loadSelectedSubmission(submissionId: string) {
    const load = ++submissionLoads
    selectedSubmissionChecked.value = false
    await moderationSubmissionsStore.loadSelectedSubmission(submissionId)
    if (load === submissionLoads) {
        selectedSubmissionChecked.value = true
    }
}

function syncSelectedModerationViewFromQuery() {
    if (isSettingsView.value) {
        return
    }

    switch (selectedViewQuery.value) {
        case 'facilities':
            moderationSubmissionsStore.setSelectedModerationListViewChosen(SelectedModerationListView.Facilities)
            return
        case 'healthcare-professionals':
            moderationSubmissionsStore
                .setSelectedModerationListViewChosen(SelectedModerationListView.HealthcareProfessionals)
            return
        case 'clinics':
            moderationSubmissionsStore.setSelectedModerationListViewChosen(SelectedModerationListView.ClinicAccounts)
            return
        case 'submissions':
        default:
            moderationSubmissionsStore.setSelectedModerationListViewChosen(SelectedModerationListView.Submissions)
    }
}

const setActiveScreenBasedOnRoute = async () => {
    await nextTick()
    // grab the relevant part of the path
    const pathSnippet = routePathForModerationScreen.value.split('/')[2] ?? ''

    // for routes that require a selected ID, check before entering the switch
    const editRoutes = ['edit-submission', 'edit-facility', 'edit-healthcare-professional']
    if (editRoutes.includes(pathSnippet) && !selectedIdFromModSubmissionList.value) {
        moderationScreenStore.setActiveScreen(ModerationScreen.Dashboard)
        moderationSubmissionsStore.selectedSubmissionId = ''
        facilitiesStore.selectedFacilityId = ''
        facilitiesStore.selectedFacilityData = undefined
        healthcareProfessionalsStore.selectedHealthcareProfessionalId = ''
        healthcareProfessionalsStore.selectedHealthcareProfessionalData = undefined
        return
    }

    switch (pathSnippet) {
        case 'edit-submission':
            moderationScreenStore.setActiveScreen(ModerationScreen.EditSubmission)
            moderationSubmissionsStore.selectedSubmissionId = selectedIdFromModSubmissionList.value
            await loadSelectedSubmission(selectedIdFromModSubmissionList.value)
            break
        case 'edit-facility':
            moderationScreenStore.setActiveScreen(ModerationScreen.EditFacility)
            facilitiesStore.selectedFacilityId = selectedIdFromModSubmissionList.value
            break
        case 'edit-healthcare-professional':
            moderationScreenStore.setActiveScreen(ModerationScreen.EditHealthcareProfessional)
            healthcareProfessionalsStore.selectedHealthcareProfessionalId = selectedIdFromModSubmissionList.value
            break
        case 'create-healthcare-professional':
            moderationScreenStore.setActiveScreen(ModerationScreen.CreateHealthcareProfessional)
            break
        case 'create-facility':
            moderationScreenStore.setActiveScreen(ModerationScreen.CreateFacility)
            break
        default:
            moderationScreenStore.setActiveScreen(ModerationScreen.Dashboard)
            syncSelectedModerationViewFromQuery()
            moderationSubmissionsStore.selectedSubmissionId = ''
            facilitiesStore.selectedFacilityId = ''
            facilitiesStore.selectedFacilityData = undefined
            healthcareProfessionalsStore.selectedHealthcareProfessionalId = ''
            healthcareProfessionalsStore.selectedHealthcareProfessionalData = undefined
            // Reset healthcareProfessionalSections
            healthcareProfessionalsStore.resetHealthcareProfessionalSectionFields()
            // Reset facilitySectionFields
            facilitiesStore.resetFacilitySectionFields()
    }
}

watch(
    [selectedIdFromModSubmissionList, routePathForModerationScreen, selectedViewQuery],
    setActiveScreenBasedOnRoute
)

onMounted(() => {
    setActiveScreenBasedOnRoute()
})
</script>
