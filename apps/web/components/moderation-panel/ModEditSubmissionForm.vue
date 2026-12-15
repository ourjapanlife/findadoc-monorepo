<template>
    <Loader />
    <div
        v-if="linkedRecordsFailed"
        role="alert"
        class="flex flex-col items-start gap-3 rounded-xl border border-error bg-error/10 p-4 text-primary-text"
        data-testid="mod-submission-linked-records-error"
    >
        <p>{{ t('modSubmissionForm.linkedRecordsFailed') }}</p>
        <button
            type="button"
            class="inline-flex min-h-11 items-center rounded-full border-2 border-primary-text-muted bg-secondary-bg px-5
            py-2 font-bold text-primary-text hover:bg-accent-bg/20"
            data-testid="mod-submission-linked-records-retry"
            @click="retryLinkedRecords"
        >
            {{ t('modSubmissionForm.retryLinkedRecords') }}
        </button>
    </div>
    <div
        v-else
        :data-mod-mode="isEditing ? 'edit' : 'preview'"
    >
        <ModSubmissionHeader
            v-if="shownSubmission"
            :submission="shownSubmission"
        />
        <ModApproveProblems
            v-if="visibleApproveProblems.length"
            :problems="visibleApproveProblems"
            @focus-problem="focusApproveProblem"
        />
        <ModApprovedSubmissionNotice
            v-if="approvedSubmission"
            :facility-id="approvedSubmission.facilityId"
            :healthcare-professional-id="approvedSubmission.healthcareProfessionalId"
        />
        <ModFormModeToggle
            v-else
            class="mb-4"
        />
        <div class="grid items-start gap-6 landscape:grid-cols-2">
            <section class="mod-sheet">
                <div
                    v-if="!currentExistingHealthcareProfessionals.length || currentFacilityRelations.length"
                    class="mod-picker"
                    :class="{ 'mod-edit-only': !linkedFacilityLabels.length }"
                >
                    <label
                        for="mod-edit-submission-form-facilities"
                        class="field-label mod-edit-only"
                    >
                        {{ t('modSubmissionForm.searchExistingFacilities') }}
                        <ModOptionalMark />
                    </label>
                    <ModSearchBar
                        v-model="selectedFacilityRelationsModel"
                        input-id="mod-edit-submission-form-facilities"
                        :place-holder-text="t('modHealthcareProfessionalSection.placeholderTextFacilitySearchBar')"
                        :no-match-text="t('modHealthcareProfessionalSection.noFacilitiesWereFound')"
                        :fields-to-display-callback="facilitiesFieldsToDisplayCallback"
                        :default-suggestions="facilitiesStore.facilityData"
                        :searching="applyFacilitySearch.pending.value"
                        :search-failed="applyFacilitySearch.failed.value"
                        @search-input-blur="applyFacilitySearch.cancel"
                        @search-input-change="handleFacilitySearchInputChange"
                    />
                    <ModTokenList
                        :labels="linkedFacilityLabels"
                        removable
                        input-id="mod-edit-submission-form-facilities"
                        @remove="removeLinkedFacility"
                    />
                    <p
                        v-if="currentFacilityRelations.length"
                        class="mt-2 text-sm text-primary-text-muted"
                        data-testid="mod-submission-linked-facility-note"
                    >
                        {{ t('modSubmissionForm.linkedFacilityReplacesNew') }}
                    </p>
                </div>
                <ModPossibleDuplicates
                    v-if="!approvedSubmission && !currentFacilityRelations.length && clinicDuplicates.length"
                    kind="clinic"
                    :items="clinicDuplicateItems"
                    @use="useDuplicateClinic"
                />
                <div
                    v-show="!currentFacilityRelations.length"
                    class="mod-edit-facility-section"
                >
                    <ModEditFacilitySection
                        :existing-facility="approvedSubmission || currentFacilityRelations.length ? null : matchedFacility"
                        @use-existing-facility="useMatchedFacility"
                    />
                </div>
            </section>
            <section class="mod-sheet">
                <div
                    v-if="!currentFacilityRelations.length || currentExistingHealthcareProfessionals.length"
                    class="mod-picker"
                    :class="{ 'mod-edit-only': !linkedHealthcareProfessionalLabels.length }"
                >
                    <label
                        for="mod-edit-submission-form-healthcare-professionals"
                        class="field-label mod-edit-only"
                    >
                        {{ t('modSubmissionForm.searchExistingHealthcareProfessionals') }}
                        <ModOptionalMark />
                    </label>
                    <ModSearchBar
                        v-model="selectedHealthcareProfessionalsModel"
                        input-id="mod-edit-submission-form-healthcare-professionals"
                        data-testid="mod-facility-section-doctor-search"
                        :place-holder-text="t('modFacilitySection.placeholderTextHealthcareProfessionalSearchbar')"
                        :no-match-text="t('modFacilitySection.noHealthcareProfessionalFound')"
                        :fields-to-display-callback="healthcareProfessionalsToDisplayCallback"
                        :default-suggestions="healthcareProfessionalsStore.healthcareProfessionalsData"
                        :searching="applyHealthcareProfessionalSearch.pending.value"
                        :search-failed="applyHealthcareProfessionalSearch.failed.value"
                        @search-input-blur="applyHealthcareProfessionalSearch.cancel"
                        @search-input-change="handleHealthcareProfessionalsInputChange"
                    />
                    <ModTokenList
                        :labels="linkedHealthcareProfessionalLabels"
                        removable
                        input-id="mod-edit-submission-form-healthcare-professionals"
                        @remove="removeLinkedHealthcareProfessional"
                    />
                    <p
                        v-if="currentExistingHealthcareProfessionals.length"
                        class="mt-2 text-sm text-primary-text-muted"
                        data-testid="mod-submission-linked-professionals-note"
                    >
                        {{ t('modSubmissionForm.linkedProfessionalsReplaceNew') }}
                    </p>
                </div>
                <ModPossibleDuplicates
                    v-if="!approvedSubmission && !currentExistingHealthcareProfessionals.length && doctorDuplicates.length"
                    kind="doctor"
                    :items="doctorDuplicateItems"
                    @use="useDuplicateDoctor"
                />
                <ModSubmittedName
                    v-if="submittedName && !currentExistingHealthcareProfessionals.length"
                    :raw="submittedName"
                />
                <div
                    v-show="!currentExistingHealthcareProfessionals.length"
                    class="mod-edit-healthcare-professional-section"
                >
                    <ModEditHealthcareProfessionalSection />
                </div>
                <NoteInputField
                    v-model="currentSubmissionNotes"
                    data-testid="submission-form-notes"
                    :label="t('modSubmissionForm.labelModNoteInput')"
                    :placeholder="t('modSubmissionForm.placeholderTextNoteInput')"
                    :required="false"
                />
            </section>
        </div>
    </div>
</template>

<script lang="ts" setup>
import { useModalStore } from '@findadoc/web-base/stores/modalStore'
import { useLoadingStore } from '@findadoc/web-base/stores/loadingStore'
import { type Ref, computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { useModerationSubmissionsStore } from '~/stores/moderationSubmissionsStore'
import {
    hiddenFacilityNamesToKeep,
    initialSubmissionFacilityIds,
    submissionNewFacilityNames
} from '~/utils/moderationSubmissionFacility'
import type { Submission,
    MutationUpdateSubmissionArgs,
    Facility,
    HealthcareProfessional } from '@findadoc/graphql'
import { Gender } from '@findadoc/graphql'
import { useI18n } from '#imports'
import { stableStringify } from '@findadoc/web-base/utils/stableStringify'
import { returnWithSuccessToast } from '~/composables/useModerationActionFeedback'
import { formErrorKey, GENERIC_FORM_ERROR_KEY, translatedFormError } from '@findadoc/web-base/utils/formErrorMessage'
import { handleModerationResponseErrors } from '~/composables/useModerationResponseHandling'
import { ModerationSubmissionActionType, useModerationSubmissionActions } from '~/composables/useModerationSubmissionActions'
import { mapIdsToEntities, withoutIndex } from '~/utils/moderationSearchUtils'
import {
    FACILITY_LINK_KEYS,
    FACILITY_MATCH_LINK_KEYS,
    linkNeedsConfirmation,
    sectionSnapshotWithout
} from '~/utils/moderationSubmissionLinks'
import { fetchFacilityById, fetchHealthcareProfessionalsWithCount } from '~/utils/graphqlHelpers'
import { useDirectoryPickerSearch } from '~/composables/useDirectoryPickerSearch'
import { useExistingFacilityMatch } from '~/composables/useExistingFacilityMatch'
import { formatFirstLocalizedFullName } from '@findadoc/web-base/utils/nameUtils'
import { namesFromSubmittedName } from '~/utils/professionalNames'
import { leaveToModerationDashboard, moderationFacilityPath, openSubmissionForReview } from '~/utils/moderationUtils'
import { leaveIfAlreadyApproved, onlyAlreadyApproved, statusFlagsForUpdate } from '~/utils/moderationSubmissionStatus'
import { provideModerationFormEditing } from '~/composables/useModerationFormMode'
import { useSearchDirectoryQuery } from '@findadoc/web-base/composables/useSearchDirectoryQuery'
import { useModerationFormValidation } from '~/composables/useModerationFormValidation'
import {
    approveOutcomeKind,
    displayClinicName,
    displayPersonName,
    nextSubmissionId,
    possibleClinicDuplicates,
    possibleDoctorDuplicates,
    submissionApproveProblems,
    type ApproveProblem
} from '~/utils/submissionApproveReview'

const toast = useAppToast()
const { t, te } = useI18n()
const router = useRouter()

const moderationSubmissionStore = useModerationSubmissionsStore()
const { moderationSubmissionAction, runModerationSubmissionAction } = useModerationSubmissionActions()
const modalStore = useModalStore()
const screenStore = useModerationScreenStore()
const loadingStore = useLoadingStore()
const facilitiesStore = useFacilitiesStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()
const { facilitySectionFields } = storeToRefs(facilitiesStore)
const { healthcareProfessionalSectionFields } = storeToRefs(healthcareProfessionalsStore)

const currentSubmissionNotes = ref('')
const editing = provideModerationFormEditing(false)
const moderationForm = useModerationFormValidation()
const isEditing = computed(() => editing.value)

// The submission on screen, once the store holds the one in the route.
const shownSubmission = computed(() => {
    const selected = moderationSubmissionStore.selectedSubmissionData
    return selected?.id === moderationSubmissionStore.selectedSubmissionId ? selected : undefined
})

// An approved submission is read-only (the API refuses changes), so it stays in preview.
const approvedSubmission = computed(() => {
    const selected = moderationSubmissionStore.selectedSubmissionData
    return selected?.isApproved && selected.id === moderationSubmissionStore.selectedSubmissionId ? selected : null
})
watch(approvedSubmission, approved => {
    if (approved) {
        editing.value = false
    }
}, { immediate: true })

// Single reactive snapshot for useUnsavedChanges (plugin shows confirmation on browser back / router leave).
const formState = computed(() => ({
    facility: JSON.parse(stableStringify(facilitySectionFields.value)),
    hp: JSON.parse(stableStringify(healthcareProfessionalSectionFields.value)),
    notes: currentSubmissionNotes.value
}))
const moderationSubmissionUnsavedStore = useModerationSubmissionUnsavedStore()
const { makeNonDirty, isDirty, tryLeave } = useUnsavedChanges({
    data: { source: formState },
    mode: 'update'
})
watch(isDirty, dirty => moderationSubmissionUnsavedStore.setEditSubmissionFormDirty(dirty), {
    immediate: true,
    flush: 'sync'
})

const isEditSubmissionFormInitialized: Ref<boolean> = ref(false)
const lastHandledActionId: Ref<number> = ref(0)
const submissionBeforeChanges: Ref<Submission | undefined> = ref(undefined)

// Keeps track of existing facilities related to new healthcare professional submission
const currentFacilityRelations: Ref<Facility[]> = ref([])
// Keeps track of existing healthcare professionals related to new facility submission
const currentExistingHealthcareProfessionals: Ref<HealthcareProfessional[]> = ref([])
const linkedFacilityLabels = computed(() =>
    currentFacilityRelations.value.map(facility =>
        [facility.nameEn, facility.nameJa].filter(Boolean).join(' · ')))
// A professional with no name on record still gets a chip, labelled by id.
const linkedHealthcareProfessionalLabels = computed(() =>
    currentExistingHealthcareProfessionals.value.map(healthcareProfessional =>
        [healthcareProfessional.names[0]?.lastName, healthcareProfessional.names[0]?.firstName]
            .filter(Boolean)
            .join(' ') || healthcareProfessional.id))
type FacilitySectionFields = typeof facilitySectionFields.value
// The new-facility and new-professional sections as they were last loaded or saved.
const cleanFacilitySection: Ref<FacilitySectionFields | null> = ref(null)
const cleanHealthcareProfessionalSection: Ref<string | null> = ref(null)
const healthcareProfessionalSectionSnapshot = () =>
    sectionSnapshotWithout(healthcareProfessionalSectionFields.value, ['facilityIds'])

/** The facility section now and when it was last loaded or saved, both without the ignored keys. */
function facilitySectionChange(ignoredKeys: readonly (keyof FacilitySectionFields)[]) {
    const clean = cleanFacilitySection.value
    return {
        current: sectionSnapshotWithout(facilitySectionFields.value, ignoredKeys),
        clean: clean === null ? null : sectionSnapshotWithout(clean, ignoredKeys)
    }
}

/** Runs a link change, asking first when the first link would hide new-record details the moderator typed. */
function changeLinks(
    linkedBefore: number,
    linkedAfter: number,
    sectionChange: { current: string, clean: string | null },
    messages: { title: string, message: string },
    apply: () => void
) {
    if (!linkNeedsConfirmation(linkedBefore, linkedAfter, sectionChange.current, sectionChange.clean)) {
        apply()
        return
    }
    useNuxtApp().$withConfirmation(apply, {
        title: messages.title,
        message: messages.message,
        textConfirm: t('modSubmissionForm.confirmLinkButton'),
        textCancel: t('common.cancel')
    })
}

function linkFacilities(newValue: Facility[], ignoredKeys: readonly (keyof FacilitySectionFields)[]) {
    changeLinks(
        currentFacilityRelations.value.length,
        newValue.length,
        facilitySectionChange(ignoredKeys),
        {
            title: t('modSubmissionForm.confirmLinkFacilityTitle'),
            message: t('modSubmissionForm.confirmLinkFacilityMessage')
        },
        () => {
            currentFacilityRelations.value = newValue
            if (isEditSubmissionFormInitialized.value) {
                healthcareProfessionalSectionFields.value.facilityIds = newValue.map(facility => facility.id)
            }
        }
    )
}

const selectedFacilityRelationsModel = computed({
    get: () => currentFacilityRelations.value,
    set: (newValue: Facility[]) => linkFacilities(newValue, FACILITY_LINK_KEYS)
})
const selectedHealthcareProfessionalsModel = computed({
    get: () => currentExistingHealthcareProfessionals.value,
    set: (newValue: HealthcareProfessional[]) => {
        changeLinks(
            currentExistingHealthcareProfessionals.value.length,
            newValue.length,
            { current: healthcareProfessionalSectionSnapshot(), clean: cleanHealthcareProfessionalSection.value },
            {
                title: t('modSubmissionForm.confirmLinkProfessionalTitle'),
                message: t('modSubmissionForm.confirmLinkProfessionalMessage')
            },
            () => {
                currentExistingHealthcareProfessionals.value = newValue
                if (isEditSubmissionFormInitialized.value) {
                    facilitySectionFields.value.healthcareProfessionalIds = newValue.map(
                        healthcareProfessional => healthcareProfessional.id
                    )
                }
            }
        )
    }
})

function removeLinkedFacility(index: number) {
    selectedFacilityRelationsModel.value = withoutIndex(currentFacilityRelations.value, index)
}

function removeLinkedHealthcareProfessional(index: number) {
    selectedHealthcareProfessionalsModel.value = withoutIndex(currentExistingHealthcareProfessionals.value, index)
}

/** The form now matches the saved submission: Back and leaving stay quiet until something changes. */
function markFormSaved() {
    makeNonDirty()
    facilitiesStore.markSectionFieldsSaved()
    healthcareProfessionalsStore.markSectionFieldsSaved()
    cleanFacilitySection.value = JSON.parse(stableStringify(facilitySectionFields.value)) as FacilitySectionFields
    cleanHealthcareProfessionalSection.value = healthcareProfessionalSectionSnapshot()
}

const { match: matchedFacility } = useExistingFacilityMatch(
    () => facilitiesStore.facilitySectionFields.googlemapsURL
)

function useMatchedFacility() {
    const match = matchedFacility.value
    if (!match) return
    const known = facilitiesStore.facilityData.find(facility => facility.id === match.id)
    linkFacilities([known ?? {
        id: match.id,
        nameEn: match.nameEn,
        nameJa: match.nameJa
    } as Facility], FACILITY_MATCH_LINK_KEYS)
}

const applyFacilitySearch = useDirectoryPickerSearch(
    query => facilitiesStore.searchFacilities(query)
)
// Typing in a picker only searches. Picking or removing a result is what changes the form.
const handleFacilitySearchInputChange = (filteredItems: Ref<Facility[]>, inputValue: string) => {
    applyFacilitySearch(filteredItems, inputValue)
}

const facilitiesFieldsToDisplayCallback = (item: Facility) => [item.nameEn, item.nameJa]

const applyHealthcareProfessionalSearch = useDirectoryPickerSearch(
    query => healthcareProfessionalsStore.searchHealthcareProfessionals(query)
)
const handleHealthcareProfessionalsInputChange = (filteredItems: Ref<HealthcareProfessional[]>, inputValue: string) => {
    applyHealthcareProfessionalSearch(filteredItems, inputValue)
}
const healthcareProfessionalsToDisplayCallback = (healthcareProfessional: HealthcareProfessional) =>
    [formatFirstLocalizedFullName(healthcareProfessional.names)]

const directory = useSearchDirectoryQuery()

const facilityLinked = computed(() => currentFacilityRelations.value.length > 0)
const professionalsLinked = computed(() => currentExistingHealthcareProfessionals.value.length > 0)

/** What Approve would refuse right now. */
const approveProblems = computed(() => submissionApproveProblems({
    facility: facilitySectionFields.value,
    facilityLinked: facilityLinked.value,
    professional: healthcareProfessionalSectionFields.value,
    professionalsLinked: professionalsLinked.value
}))
// The summary shows after a blocked Approve and updates as each field is fixed.
const approveAttempted = ref(false)
const visibleApproveProblems = computed(() => approveAttempted.value ? approveProblems.value : [])

async function focusApproveProblem(problem: ApproveProblem) {
    editing.value = true
    await nextTick()
    const target = document.querySelector<HTMLElement>(problem.selector)
    if (!target) {
        return
    }
    target.closest('details')?.setAttribute('open', '')
    const control = target.matches('input, select, textarea, button')
        ? target
        : target.querySelector<HTMLElement>('input:not([disabled]), select, textarea, button')
    target.scrollIntoView({ block: 'center' })
    control?.focus({ preventScroll: true })
}

/** Shows every problem at once in Edit, with the first field focused. Returns true when Approve may go on. */
async function checkBeforeApprove(): Promise<boolean> {
    const first = approveProblems.value[0]
    if (!first) {
        return true
    }
    // Fields on screen show their own errors. The list below the header covers what no field shows.
    approveAttempted.value = !await moderationForm.showErrors()
    if (approveAttempted.value) {
        await focusApproveProblem(first)
    }
    return false
}

const submittedName = computed(() => shownSubmission.value?.healthcareProfessionalName.trim() ?? '')

// An approved listing is published, so it matches itself in the directory. It offers no duplicates.
const reviewsDuplicates = computed(() => isEditSubmissionFormInitialized.value && !approvedSubmission.value)
const clinicDuplicates = computed(() => reviewsDuplicates.value
    ? possibleClinicDuplicates(facilitySectionFields.value, directory.data.value?.facilities ?? [])
        .filter(duplicate => duplicate.facility.id !== matchedFacility.value?.id)
    : [])
const clinicDuplicateItems = computed(() => clinicDuplicates.value.map(duplicate => ({
    id: duplicate.facility.id,
    label: displayClinicName(duplicate.facility),
    reasons: duplicate.reasons
})))
const doctorDuplicates = computed(() => reviewsDuplicates.value
    ? possibleDoctorDuplicates(healthcareProfessionalSectionFields.value.names, directory.data.value?.professionals ?? [])
    : [])
const doctorDuplicateItems = computed(() => doctorDuplicates.value.map(professional => ({
    id: professional.id,
    label: displayPersonName(professional.names),
    reasons: ['name' as const]
})))

function useDuplicateClinic(id: string) {
    const known = facilitiesStore.facilityData.find(facility => facility.id === id)
      ?? directory.data.value?.facilities.find(facility => facility.id === id)
    if (known) {
        selectedFacilityRelationsModel.value = [known]
    }
}

function useDuplicateDoctor(id: string) {
    const professional = doctorDuplicates.value.find(candidate => candidate.id === id)
    if (professional) {
        selectedHealthcareProfessionalsModel.value = [professional]
    }
}

/** The confirmation names what Approve writes, then anything that looks like a duplicate. */
const approveConfirmationMessage = computed(() => {
    const clinic = facilityLinked.value
        ? linkedFacilityLabels.value.join(', ')
        : displayClinicName(facilitySectionFields.value)
    const doctor = professionalsLinked.value
        ? currentExistingHealthcareProfessionals.value.map(professional => displayPersonName(professional.names)).join(', ')
        : displayPersonName(healthcareProfessionalSectionFields.value.names)
    const kind = approveOutcomeKind(facilityLinked.value, professionalsLinked.value)
    const lines = [t(`modSubmissionForm.approveOutcome.${kind}`, { clinic, doctor })]
    if (!facilityLinked.value && matchedFacility.value) {
        lines.push(t('modSubmissionForm.approveWarningMapsMatch', { clinic: displayClinicName(matchedFacility.value) }))
    }
    if (!facilityLinked.value && clinicDuplicates.value.length) {
        lines.push(t('modSubmissionForm.approveWarningClinicDuplicates', {
            clinics: clinicDuplicateItems.value.map(item => item.label).join(', ')
        }))
    }
    if (!professionalsLinked.value && doctorDuplicates.value.length) {
        lines.push(t('modSubmissionForm.approveWarningDoctorDuplicates', {
            doctors: doctorDuplicateItems.value.map(item => item.label).join(', ')
        }))
    }
    return lines.join('\n\n')
})

// Manual deep copy function for submission data
function createSubmissionDeepCopy(submissionData: Submission): Submission {
    return {
        ...submissionData,
        facility: submissionData.facility
            ? {
                ...submissionData.facility,
                contact: submissionData.facility.contact
                    ? {
                        ...submissionData.facility.contact,
                        address: submissionData.facility.contact.address
                            ? { ...submissionData.facility.contact.address }
                            : null
                    }
                    : undefined,
                healthcareProfessionalIds: [...submissionData.facility.healthcareProfessionalIds]
            }
            : undefined,
        healthcareProfessionals: submissionData.healthcareProfessionals?.map(hp => ({
            ...hp,
            names: hp.names.map(name => ({ ...name })),
            degrees: hp.degrees ? [...hp.degrees] : [],
            specialties: hp.specialties ? [...hp.specialties] : [],
            spokenLanguages: hp.spokenLanguages ? [...hp.spokenLanguages] : [],
            facilityIds: hp.facilityIds ? [...hp.facilityIds] : []
        })) || []
    }
}

// Only the latest fill may set the linked records, so a slow answer for an older submission is dropped.
let linkedRecordLoads = 0

/**
 * The pickers keep only the first page in memory. After a reload a linked clinic or professional
 * outside it would look unlinked, and approving would treat it as new, so those are read by id.
 */
async function loadMissingLinkedRecords(): Promise<boolean> {
    const load = ++linkedRecordLoads
    const missingFacilityIds = healthcareProfessionalSectionFields.value.facilityIds
        .filter(id => !currentFacilityRelations.value.some(facility => facility.id === id))
    const missingProfessionalIds = facilitySectionFields.value.healthcareProfessionalIds
        .filter(id => !currentExistingHealthcareProfessionals.value.some(professional => professional.id === id))
    if (!missingFacilityIds.length && !missingProfessionalIds.length) {
        return true
    }
    try {
        const [facilities, professionals] = await Promise.all([
            Promise.all(missingFacilityIds.map(id => fetchFacilityById(id))),
            missingProfessionalIds.length
                ? fetchHealthcareProfessionalsWithCount({
                    ids: missingProfessionalIds,
                    offset: 0,
                    limit: missingProfessionalIds.length
                })
                : Promise.resolve({ filteredSearchResults: [] as HealthcareProfessional[] })
        ])
        // A newer fill decides for itself.
        if (load !== linkedRecordLoads) {
            return true
        }
        currentFacilityRelations.value = mapIdsToEntities(
            healthcareProfessionalSectionFields.value.facilityIds,
            [
                ...currentFacilityRelations.value,
                ...facilities.filter((facility): facility is Facility => facility !== undefined)
            ]
        )
        currentExistingHealthcareProfessionals.value = mapIdsToEntities(
            facilitySectionFields.value.healthcareProfessionalIds,
            [...currentExistingHealthcareProfessionals.value, ...professionals.filteredSearchResults]
        )
        return true
    } catch (error) {
        console.error(`Error fetching linked records: ${JSON.stringify(error)}`)
        return false
    }
}

// Set when a linked clinic or professional could not load. Approving then would treat the link as new.
const linkedRecordsFailed = ref(false)

async function retryLinkedRecords() {
    linkedRecordsFailed.value = false
    loadingStore.setIsLoading(true)
    linkedRecordsFailed.value = !await loadMissingLinkedRecords()
    loadingStore.setIsLoading(false)
}

function initializeSubmissionFormValues(submissionData: Submission | undefined) {
    // Create a deep copy of the submission data to preserve the original state
    if (submissionData) {
        submissionBeforeChanges.value = createSubmissionDeepCopy(submissionData)
    }

    if (submissionData && submissionData.notes) {
        currentSubmissionNotes.value = submissionData.notes
    }

    const facilitySectionFields = facilitiesStore.facilitySectionFields
    const healthcareProfessionalSections
        = healthcareProfessionalsStore.healthcareProfessionalSectionFields

    // Facility fields
    facilitySectionFields.nameEn = submissionData?.facility?.nameEn ?? ''
    facilitySectionFields.nameJa = submissionData?.facility?.nameJa ?? ''
    facilitySectionFields.phone = submissionData?.facility?.contact?.phone ?? ''
    facilitySectionFields.email = submissionData?.facility?.contact?.email ?? ''
    facilitySectionFields.website = submissionData?.facility?.contact?.website ?? ''
    facilitySectionFields.postalCode
        = submissionData?.facility?.contact?.address?.postalCode ?? ''
    facilitySectionFields.prefectureEn
        = submissionData?.facility?.contact?.address?.prefectureEn ?? ''
    facilitySectionFields.cityEn
        = submissionData?.facility?.contact?.address?.cityEn ?? ''
    facilitySectionFields.addressLine1En
        = submissionData?.facility?.contact?.address?.addressLine1En ?? ''
    facilitySectionFields.addressLine2En
        = submissionData?.facility?.contact?.address?.addressLine2En ?? ''
    facilitySectionFields.prefectureJa
        = submissionData?.facility?.contact?.address?.prefectureJa ?? ''
    facilitySectionFields.cityJa
        = submissionData?.facility?.contact?.address?.cityJa ?? ''
    facilitySectionFields.cityId = submissionData?.facility?.cityId ?? ''
    facilitySectionFields.addressLine1Ja
        = submissionData?.facility?.contact?.address?.addressLine1Ja ?? ''
    facilitySectionFields.addressLine2Ja
        = submissionData?.facility?.contact?.address?.addressLine2Ja ?? ''
    facilitySectionFields.mapLatitude
        = submissionData?.facility?.mapLatitude?.toString() ?? ''
    facilitySectionFields.mapLongitude
        = submissionData?.facility?.mapLongitude?.toString() ?? ''
    facilitySectionFields.online = submissionData?.facility?.online === true

    facilitySectionFields.googlemapsURL
        = submissionData?.facility?.contact?.googleMapsUrl
          ?? submissionData?.googleMapsUrl
          ?? ''

    facilitySectionFields.healthcareProfessionalIds = submissionData?.facility?.healthcareProfessionalIds ?? []
    // A searched person may sit outside the preloaded page. Keep the object already picked.
    currentExistingHealthcareProfessionals.value = mapIdsToEntities(
        facilitySectionFields.healthcareProfessionalIds,
        [
            ...currentExistingHealthcareProfessionals.value,
            ...healthcareProfessionalsStore.healthcareProfessionalsData
        ]
    )

    // Healthcare Professionals fields
    const hp = submissionData?.healthcareProfessionals?.[0]

    // The submitter's free-text name goes under the locale its script belongs to.
    healthcareProfessionalSections.names
        = hp?.names ?? namesFromSubmittedName(submissionData?.healthcareProfessionalName ?? '')

    healthcareProfessionalSections.facilityIds
        = initialSubmissionFacilityIds(
            submissionData,
            isEditSubmissionFormInitialized.value ? healthcareProfessionalSections.facilityIds : null
        )
    // A searched clinic may sit outside the preloaded page. Keep the object already picked.
    currentFacilityRelations.value = mapIdsToEntities(
        healthcareProfessionalSections.facilityIds,
        [
            ...currentFacilityRelations.value,
            ...facilitiesStore.facilityData
        ]
    )

    if (submissionData?.healthcareProfessionals?.[0]?.additionalInfoForPatients) {
        healthcareProfessionalSections.additionalInfoForPatients
            = submissionData.healthcareProfessionals[0].additionalInfoForPatients
    }

    if (submissionData?.healthcareProfessionals?.[0]?.degrees) {
        healthcareProfessionalSections.degrees
            = submissionData.healthcareProfessionals[0].degrees
    }
    if (submissionData?.healthcareProfessionals?.[0]?.specialties) {
        healthcareProfessionalSections.specialties
            = submissionData.healthcareProfessionals[0].specialties
    }
    // A draft without a gender is UNKNOWN, like a new professional.
    healthcareProfessionalSections.gender = hp?.gender ?? Gender.Unknown

    // Always include submissionData.spokenLanguages, append hp.spokenLanguages, remove duplicates
    healthcareProfessionalSections.spokenLanguages = [
        ...(submissionData?.spokenLanguages ?? []),
        ...(hp?.spokenLanguages ?? [])
    ].filter((value, index, self) => self.indexOf(value) === index)
}

// •
// • submissionFormFieldsBeforeChanges (“before” snapshot)
// • facilitiesStore.facilitySectionFields → facility
// • healthcareProfessionalsStore.healthcareProfessionalSectionFields → hp
async function saveSubmissionDraft(
    e: Event,
    options: {
        showSuccessToast?: boolean
        shouldExitAfterUpdate?: boolean
        shouldResetModalRefsAfterUpdate?: boolean
    } = {}
): Promise<boolean> {
    e.preventDefault()

    const id = moderationSubmissionStore.selectedSubmissionId || ''
    if (!id) {
        toast.error(t('modSubmissionForm.errorMessageFacilityId'))
        console.error(t('modSubmissionForm.errorMessageFacilityId'))
        await resetModalRefs()
        return false
    }

    const facilitySubmissionUpdate = {
        ...submissionNewFacilityNames(facilitiesStore.facilitySectionFields, currentFacilityRelations.value.length > 0),
        contact: {
            email: facilitiesStore.facilitySectionFields.email,
            phone: facilitiesStore.facilitySectionFields.phone,
            website: facilitiesStore.facilitySectionFields.website,
            ...(facilitiesStore.facilitySectionFields.online === true
                ? { googleMapsUrl: '' }
                : {
                    googleMapsUrl: facilitiesStore.facilitySectionFields.googlemapsURL,
                    address: {
                        postalCode: facilitiesStore.facilitySectionFields.postalCode,
                        prefectureEn: facilitiesStore.facilitySectionFields.prefectureEn,
                        cityEn: facilitiesStore.facilitySectionFields.cityEn,
                        addressLine1En: facilitiesStore.facilitySectionFields.addressLine1En,
                        addressLine2En: facilitiesStore.facilitySectionFields.addressLine2En,
                        prefectureJa: facilitiesStore.facilitySectionFields.prefectureJa,
                        cityJa: facilitiesStore.facilitySectionFields.cityJa,
                        addressLine1Ja: facilitiesStore.facilitySectionFields.addressLine1Ja,
                        addressLine2Ja: facilitiesStore.facilitySectionFields.addressLine2Ja
                    }
                })
        },
        healthcareProfessionalIds: facilitiesStore.facilitySectionFields.healthcareProfessionalIds,
        ...(facilitiesStore.facilitySectionFields.online === true
            ? { online: true, mapLatitude: null, mapLongitude: null }
            : {
                mapLatitude: parseFloat(facilitiesStore.facilitySectionFields.mapLatitude),
                mapLongitude: parseFloat(facilitiesStore.facilitySectionFields.mapLongitude),
                ...(facilitiesStore.facilitySectionFields.cityId
                    ? { cityId: facilitiesStore.facilitySectionFields.cityId }
                    : {})
            })
    }

    const healthcareProfessionalUpdate = [
        {
            additionalInfoForPatients: healthcareProfessionalsStore.healthcareProfessionalSectionFields.additionalInfoForPatients,
            degrees: healthcareProfessionalsStore.healthcareProfessionalSectionFields.degrees,
            specialties: healthcareProfessionalsStore.healthcareProfessionalSectionFields.specialties,
            gender: healthcareProfessionalsStore.healthcareProfessionalSectionFields.gender,
            spokenLanguages: healthcareProfessionalsStore.healthcareProfessionalSectionFields.spokenLanguages,
            names: healthcareProfessionalsStore.healthcareProfessionalSectionFields.names,
            facilityIds: healthcareProfessionalsStore.healthcareProfessionalSectionFields.facilityIds
        }
    ]

    const submissionInputVariables: MutationUpdateSubmissionArgs = {
        id,
        input: {
            ...statusFlagsForUpdate(moderationSubmissionStore.selectedSubmissionData),
            facility: facilitySubmissionUpdate,
            healthcareProfessionals: healthcareProfessionalUpdate,
            notes: currentSubmissionNotes.value
        }
    }

    const result = await moderationSubmissionStore.updateSubmission(submissionInputVariables)
    // Another moderator approved it while this form was open. It is read-only now.
    const leftApproved = await leaveIfAlreadyApproved(result, {
        t,
        showInfo: message => toast.info(message),
        leave: () => leaveToModerationDashboard(router, screenStore, modalStore, 'submissions')
    })
    if (leftApproved) {
        return false
    }
    if (handleModerationResponseErrors(result, toast, t, te)) {
        await resetModalRefs()
        return false
    }

    const updatedSubmission = result.data?.updateSubmission
    if (!updatedSubmission) {
        toast.error(translatedFormError(t, GENERIC_FORM_ERROR_KEY))
        await resetModalRefs()
        return false
    }

    const selectedCityId = facilitiesStore.facilitySectionFields.cityId
    const keptNames = hiddenFacilityNamesToKeep(facilitiesStore.facilitySectionFields, currentFacilityRelations.value.length > 0)
    initializeSubmissionFormValues(updatedSubmission)
    facilitiesStore.facilitySectionFields.cityId = selectedCityId
    if (keptNames) {
        facilitiesStore.facilitySectionFields.nameEn = keptNames.nameEn
        facilitiesStore.facilitySectionFields.nameJa = keptNames.nameJa
    }
    await nextTick()
    markFormSaved()

    if (options.showSuccessToast ?? true) {
        returnWithSuccessToast(result, toast, t, 'modSubmissionForm.successMessageUpdated')
    }
    if (options.shouldExitAfterUpdate) {
        await leaveToModerationDashboard(router, screenStore, modalStore, 'submissions')
        return true
    }

    if (options.shouldResetModalRefsAfterUpdate) {
        await resetModalRefs()
    }
    return true
}

/** The submission ids in the current queue, in the order the list shows them. */
const queueOrder = () => moderationSubmissionStore.filteredSubmissionDataForListComponent.map(submission => submission.id)

/**
 * After Approve or Decline: the next submission in the same queue when asked for, else the list.
 * The store has already reloaded the queue, so a submission someone else decided is skipped.
 */
async function leaveAfterDecision(goToNext: boolean, previousOrder: readonly string[]) {
    if (goToNext) {
        const nextId = nextSubmissionId(previousOrder, moderationSubmissionStore.selectedSubmissionId, queueOrder())
        if (nextId !== null) {
            await openSubmissionForReview(router, nextId, modalStore)
            return
        }
        toast.info(t('modSubmissionForm.queueEmpty'))
    }
    await leaveToModerationDashboard(router, screenStore, modalStore, 'submissions')
}

function toastApproved(facilityId: string | null | undefined) {
    toast.success(t('modSubmissionForm.successMessageApproved'), facilityId
        ? {
            action: {
                label: t('modSubmissionForm.openApprovedFacility'),
                altText: t('modSubmissionForm.openApprovedFacility'),
                onClick: () => {
                    void router.push(moderationFacilityPath(router, facilityId))
                }
            }
        }
        : undefined)
}

async function confirmAndApproveSubmission(goToNext: boolean) {
    const previousOrder = queueOrder()
    const selectedSubmissionData = moderationSubmissionStore.selectedSubmissionData
    // This prevents submission of an already approved submission the backend does this but as an extra visual and check
    if (selectedSubmissionData && selectedSubmissionData.isApproved) {
        toast.info(translatedFormError(t, formErrorKey.submissionAlreadyApproved))
        await resetModalRefs()
        return
    }

    // Checked before the dialog opened. A field changed since then is caught here.
    if (!await checkBeforeApprove()) {
        await resetModalRefs()
        return
    }

    try {
        // This updates submission before approving since moderators might not think to update first
        const draftSaved = await saveSubmissionDraft(
            new Event('submit', { bubbles: false, cancelable: true }),
            { showSuccessToast: false }
        )
        if (!draftSaved) {
            return
        }
        const result = await moderationSubmissionStore.approveSubmission()
        await resetModalRefs()
        if (!result) {
            toast.error(translatedFormError(t, GENERIC_FORM_ERROR_KEY))
            return
        }
        if (onlyAlreadyApproved(result)) {
            toastApproved(null)
            await leaveAfterDecision(goToNext, previousOrder)
            return
        }
        if (handleModerationResponseErrors(result, toast, t, te)) {
            return
        }
        const approved = result.data?.updateSubmission
        if (!approved) {
            toast.error(translatedFormError(t, GENERIC_FORM_ERROR_KEY))
            return
        }
        toastApproved(approved.facilityId)
        await leaveAfterDecision(goToNext, previousOrder)
    } catch {
        toast.error(translatedFormError(t, GENERIC_FORM_ERROR_KEY))
        await resetModalRefs()
    }
}

const resetModalRefs = async () => {
    await nextTick()
    modalStore.hideModal()
}

const rejectSubmission = async (goToNext: boolean) => {
    const previousOrder = queueOrder()
    const result = await moderationSubmissionStore.rejectSubmission()
    await resetModalRefs()
    if (!result) {
        toast.error(translatedFormError(t, GENERIC_FORM_ERROR_KEY))
        return
    }
    if (handleModerationResponseErrors(result, toast, t, te)) {
        return
    }
    if (!result.data?.updateSubmission) {
        toast.error(translatedFormError(t, GENERIC_FORM_ERROR_KEY))
        return
    }
    toast.success(t('modSubmissionForm.submissionRejected'))
    await leaveAfterDecision(goToNext, previousOrder)
}

/** Validates first, then asks with the outcome spelled out. Nothing opens while a field is missing. */
async function requestApprove(type: ModerationSubmissionActionType) {
    if (!await checkBeforeApprove()) {
        return
    }
    const goToNext = type === ModerationSubmissionActionType.ApproveAndNext
    useNuxtApp().$withConfirmation(async () => {
        // Awaited so the dialog keeps its spinner until the request finishes.
        await runModerationSubmissionAction(type, () => confirmAndApproveSubmission(goToNext))
    }, {
        title: t('modEditSubmissionTopNav.approve'),
        message: approveConfirmationMessage.value,
        textConfirm: t('modSubmissionForm.approveConfirmButton'),
        textCancel: t('common.cancel')
    })
}

function requestReject(type: ModerationSubmissionActionType) {
    const goToNext = type === ModerationSubmissionActionType.RejectAndNext
    useNuxtApp().$withConfirmation(async () => {
        // Awaited so the dialog keeps its spinner until the request finishes.
        await runModerationSubmissionAction(type, () => rejectSubmission(goToNext))
    }, {
        title: t('modEditSubmissionTopNav.reject'),
        message: t('modSubmissionForm.rejectSubmissionConfirmationMessage'),
        textConfirm: t('modSubmissionForm.rejectSubmissionConfirmationButton'),
        textCancel: t('common.cancel'),
        destructive: true
    })
}

const isApproveAction = (type: ModerationSubmissionActionType) =>
    type === ModerationSubmissionActionType.Approve || type === ModerationSubmissionActionType.ApproveAndNext

watch(
    moderationSubmissionAction,
    action => {
        if (!action || action.id === lastHandledActionId.value) {
            return
        }

        lastHandledActionId.value = action.id

        // A half-loaded form would save or approve empty fields. The topbar stays disabled until the form
        // is ready, so this only drops a stray action. It is not replayed after load: the last action is
        // shared state, and replaying it could rerun an action from a submission opened earlier.
        if (!isEditSubmissionFormInitialized.value) {
            return
        }

        if (approvedSubmission.value) {
            toast.info(translatedFormError(t, formErrorKey.submissionAlreadyApproved))
            return
        }

        if (linkedRecordsFailed.value && isApproveAction(action.type)) {
            toast.error(t('modSubmissionForm.linkedRecordsFailed'))
            return
        }

        switch (action.type) {
            case ModerationSubmissionActionType.Approve:
            case ModerationSubmissionActionType.ApproveAndNext:
                void requestApprove(action.type)
                return
            case ModerationSubmissionActionType.Reject:
            case ModerationSubmissionActionType.RejectAndNext:
                requestReject(action.type)
                return
            case ModerationSubmissionActionType.UpdateAndExit:
                void runModerationSubmissionAction(action.type, () => saveSubmissionDraft(
                    new Event('submit', { bubbles: false, cancelable: true }),
                    { shouldExitAfterUpdate: true }
                ))
                return
            case ModerationSubmissionActionType.Update:
                void runModerationSubmissionAction(action.type, () => saveSubmissionDraft(
                    new Event('submit', { bubbles: false, cancelable: true }),
                    { shouldResetModalRefsAfterUpdate: true }
                ))
        }
    }
)

// Bumped on unmount, so a mount that finishes loading after the user left registers nothing.
let mountGeneration = 0

onUnmounted(() => {
    mountGeneration++
    moderationSubmissionUnsavedStore.registerEditFormTryLeave(null)
    moderationSubmissionUnsavedStore.setEditSubmissionFormDirty(false)
    moderationSubmissionUnsavedStore.setEditSubmissionFormReady(false)
})

onMounted(async () => {
    const generation = ++mountGeneration
    isEditSubmissionFormInitialized.value = false

    loadingStore.setIsLoading(true)

    if (!moderationSubmissionStore.submissionsData.length) {
        await moderationSubmissionStore.getSubmissions()
    }

    // This will fetch the facilities if sent here by link or a page is refreshed
    if (!facilitiesStore.facilityData.length) {
        await facilitiesStore.getFacilities()
    }

    // This will fetch the healthcare professionals if sent here by link or a page is refreshed
    if (!healthcareProfessionalsStore.healthcareProfessionalsData.length) {
        await healthcareProfessionalsStore.getHealthcareProfessionals()
    }

    moderationSubmissionStore.filterSelectedSubmission(moderationSubmissionStore.selectedSubmissionId)

    await nextTick()

    initializeSubmissionFormValues(moderationSubmissionStore.selectedSubmissionData)
    linkedRecordsFailed.value = !await loadMissingLinkedRecords()
    if (generation !== mountGeneration) {
        return
    }

    await nextTick()
    markFormSaved()

    await nextTick()
    if (generation !== mountGeneration) {
        return
    }

    isEditSubmissionFormInitialized.value = true
    moderationSubmissionUnsavedStore.registerEditFormTryLeave(tryLeave)
    moderationSubmissionUnsavedStore.setEditSubmissionFormReady(true)
    loadingStore.setIsLoading(false)
})
</script>
