<template>
    <div class="flex flex-col md:h-full md:min-h-0 md:overflow-hidden">
        <div
            v-if="moderationScreenStore.listScreenIsActive()"
            class="flex flex-col md:h-full md:min-h-0"
        >
            <ModClinicAccounts v-if="isClinicAccountsView" />
            <ModListingClaims v-else-if="currentRoute?.view === MODERATION_SECTION.claims" />
            <ModChangeRequests v-else-if="currentRoute?.view === MODERATION_SECTION.changeRequests" />
            <ModLicenseChecks v-else-if="currentRoute?.view === MODERATION_SECTION.licenseChecks" />
            <ModListContainer v-else />
        </div>
        <div
            v-if="moderationScreenStore.editSubmissionScreenIsActive()"
            class="relative md:h-full md:min-h-0 md:overflow-y-auto"
        >
            <form class="p-4">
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
            class="relative md:h-full md:min-h-0 md:overflow-y-auto"
        >
            <form class="p-4">
                <ModFormErrorSummary />
                <ModCreateFacilitySection />
            </form>
        </div>
        <div
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            class="relative md:h-full md:min-h-0 md:overflow-y-auto"
        >
            <form class="p-4">
                <ModFormErrorSummary />
                <ModEditFacilitySection />
            </form>
        </div>
        <div
            v-if="moderationScreenStore.editHealthcareProfessionalScreenIsActive()"
            class="relative md:h-full md:min-h-0 md:overflow-y-auto"
        >
            <form class="p-4">
                <ModFormErrorSummary />
                <ModEditHealthcareProfessionalSection />
            </form>
        </div>
        <div
            v-if="moderationScreenStore.createHealthcareProfessionalScreenIsActive()"
            class="relative md:h-full md:min-h-0 md:overflow-y-auto"
        >
            <form class="p-4">
                <ModFormErrorSummary />
                <ModCreateHealthcareProfessionalSection />
            </form>
        </div>
        <div
            v-if="moderationScreenStore.clinicAccountScreenIsActive() && currentRoute !== null"
            class="relative md:h-full md:min-h-0 md:overflow-y-auto"
        >
            <ModClinicAccount :facility-id="currentRoute.id" />
        </div>
        <div
            v-if="moderationScreenStore.listingClaimScreenIsActive() && currentRoute !== null"
            class="relative md:h-full md:min-h-0 md:overflow-y-auto"
        >
            <ModListingClaimReview :claim-id="currentRoute.id" />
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
import { isCorrection } from '~/utils/moderationSubmissionStatus'
import { MODERATION_SECTION, moderationRoute, type ModerationSection } from '~/utils/moderationRoutes'

const route = useRoute()

const moderationScreenStore = useModerationScreenStore()
const moderationSubmissionsStore = useModerationSubmissionsStore()
const facilitiesStore = useFacilitiesStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()

const currentRoute = computed(() => moderationRoute(route.path))
const isClinicAccountsView = computed(() => currentRoute.value?.view === MODERATION_SECTION.clinics)

// A visitor correction opens the before → after review, a listing opens the edit form.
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

const LIST_VIEW: Record<ModerationSection, SelectedModerationListView> = {
    [MODERATION_SECTION.submissions]: SelectedModerationListView.Submissions,
    [MODERATION_SECTION.facilities]: SelectedModerationListView.Facilities,
    [MODERATION_SECTION.healthcareProfessionals]: SelectedModerationListView.HealthcareProfessionals,
    [MODERATION_SECTION.clinics]: SelectedModerationListView.ClinicAccounts,
    [MODERATION_SECTION.claims]: SelectedModerationListView.ListingClaims,
    [MODERATION_SECTION.changeRequests]: SelectedModerationListView.ChangeRequests,
    [MODERATION_SECTION.licenseChecks]: SelectedModerationListView.LicenseChecks
}

function showList(view: ModerationSection) {
    moderationScreenStore.setActiveScreen(ModerationScreen.List)
    moderationSubmissionsStore.setSelectedModerationListViewChosen(LIST_VIEW[view])
    moderationSubmissionsStore.selectedSubmissionId = ''
    facilitiesStore.selectedFacilityId = ''
    facilitiesStore.selectedFacilityData = undefined
    healthcareProfessionalsStore.selectedHealthcareProfessionalId = ''
    healthcareProfessionalsStore.selectedHealthcareProfessionalData = undefined
    healthcareProfessionalsStore.resetHealthcareProfessionalSectionFields()
    facilitiesStore.resetFacilitySectionFields()
}

/** The path names the screen: `/submissions/{id}` edits a submission, `/facilities/new` creates one. */
async function setActiveScreenBasedOnRoute() {
    await nextTick()
    const target = currentRoute.value
    if (target === null) {
        return
    }

    switch (target.screen) {
        case ModerationScreen.EditSubmission:
            moderationScreenStore.setActiveScreen(ModerationScreen.EditSubmission)
            moderationSubmissionsStore.selectedSubmissionId = target.id
            await loadSelectedSubmission(target.id)
            break
        case ModerationScreen.EditFacility:
            moderationScreenStore.setActiveScreen(ModerationScreen.EditFacility)
            facilitiesStore.selectedFacilityId = target.id
            break
        case ModerationScreen.EditHealthcareProfessional:
            moderationScreenStore.setActiveScreen(ModerationScreen.EditHealthcareProfessional)
            healthcareProfessionalsStore.selectedHealthcareProfessionalId = target.id
            break
        case ModerationScreen.CreateHealthcareProfessional:
        case ModerationScreen.CreateFacility:
        case ModerationScreen.ClinicAccount:
        case ModerationScreen.ListingClaim:
            moderationScreenStore.setActiveScreen(target.screen)
            break
        default:
            showList(target.view)
    }
}

watch(() => route.path, setActiveScreenBasedOnRoute)

onMounted(() => {
    void setActiveScreenBasedOnRoute()
})
</script>
