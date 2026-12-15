<template>
    <Loader v-if="moderationScreenStore.editFacilityScreenIsActive()" />
    <ModRecordNotFound v-if="facilityNotFound" />
    <div
        v-if="isFacilitySectionInitialized"
        class="mod-sheet"
        :data-mod-mode="isEditing ? 'edit' : 'preview'"
    >
        <div class="flex flex-wrap items-center justify-between gap-3">
            <ModFormKind
                kind="facility"
                :label="t('modFacilitySection.facilityHeading')"
            />
            <ModFormModeToggle v-if="ownsFormMode" />
        </div>
        <ModFacilityForm
            mode="edit"
            :existing-facility="existingFacility"
            @use-existing-facility="emit('useExistingFacility')"
        />
    </div>
</template>

<script lang="ts" setup>
import { useLoadingStore } from '@findadoc/web-base/stores/loadingStore'
import { type Ref, ref, computed, onUnmounted, nextTick, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { useRoute } from 'vue-router'
import { useModerationScreenStore } from '~/stores/moderationScreenStore'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { useI18n } from '#imports'
import { stableStringify } from '@findadoc/web-base/utils/stableStringify'
import { useModerationSubmissionUnsavedStore } from '~/stores/moderationSubmissionUnsavedStore'
import { provideModerationFormEditing, useModerationFormEditing } from '~/composables/useModerationFormMode'
import ModFacilityForm from '~/components/moderation-panel/ModFacilityForm.vue'
import type { ExistingFacilityMatch } from '@findadoc/web-base/utils/existingFacility'

defineProps<{
    /** Set by the submission form, which owns the lookup. Undefined means the form looks it up. */
    existingFacility?: ExistingFacilityMatch | null
}>()

const emit = defineEmits<{
    useExistingFacility: []
}>()

const toast = useAppToast()
const route = useRoute()
const { t } = useI18n()
const loadingStore = useLoadingStore()
const moderationScreenStore = useModerationScreenStore()
const facilityStore = useFacilitiesStore()
const { facilitySectionFields } = storeToRefs(facilityStore)
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()
const isFacilitySectionInitialized: Ref<boolean> = ref(false)
// Set when the facility in the URL did not load, so the screen says so instead of showing an empty form.
const facilityNotFound: Ref<boolean> = ref(false)
const ownsFormMode = moderationScreenStore.editFacilityScreenIsActive()
  && !moderationScreenStore.editSubmissionScreenIsActive()
const ownedEditing = ownsFormMode ? provideModerationFormEditing(false) : null
const parentEditing = useModerationFormEditing()
const isEditing = computed(() => ownedEditing?.value ?? parentEditing.value)

const facilityFormState = computed(() =>
    JSON.parse(stableStringify(facilitySectionFields.value)))
const moderationSubmissionUnsavedStore = useModerationSubmissionUnsavedStore()
const { makeNonDirty: makeFacilityFormNonDirty, tryLeave: tryLeaveFacilityForm } = useUnsavedChanges({
    data: { source: facilityFormState },
    mode: 'update'
})

watch(
    () => facilityStore.unsavedChangesResetTick,
    () => {
        makeFacilityFormNonDirty()
    },
    { flush: 'sync' }
)

const routeFacilityId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
// Only the latest load may fill the form, so a slow answer for an older id is dropped.
let facilitySectionLoads = 0

/** Fills the form from the facility in the URL. A reload fetches it by id instead of starting empty. */
async function initializeFacilitySection(id: string) {
    const load = ++facilitySectionLoads
    isFacilitySectionInitialized.value = false
    facilityNotFound.value = false
    // Leaving the edit route clears the id before this section unmounts. There is nothing to load.
    if (!id) {
        return
    }

    loadingStore.setIsLoading(true)
    const [facility] = await Promise.all([
        facilityStore.loadSelectedFacility(id),
        healthcareProfessionalsStore.healthcareProfessionalsData.length
            ? Promise.resolve()
            : healthcareProfessionalsStore.getHealthcareProfessionals()
    ])
    if (load !== facilitySectionLoads) {
        return
    }
    loadingStore.setIsLoading(false)
    if (facility === undefined) {
        facilityNotFound.value = true
        toast.error(t('modFacilitySection.errorMessageFacilityId'))
        return
    }

    // A pending add or remove belongs to the facility it was made on, not the one opened next.
    // Cleared here, not in initializeFacilitySectionValues: a save calls that and must keep edits made meanwhile.
    facilityStore.facilitySectionFields.healthProfessionalsRelations = []
    facilityStore.initializeFacilitySectionValues(facility)

    // Wait for the fields to render before the form counts as clean.
    await nextTick()
    if (load !== facilitySectionLoads) {
        return
    }
    isFacilitySectionInitialized.value = true
    makeFacilityFormNonDirty()
    moderationSubmissionUnsavedStore.registerEditFormTryLeave(tryLeaveFacilityForm)
}

// The submission screen fills this section itself. Elsewhere the URL id drives it, so a reload
// or a link to another record loads that record.
const loadsFromRoute = !moderationScreenStore.editSubmissionScreenIsActive()
if (loadsFromRoute) {
    watch(routeFacilityId, initializeFacilitySection, { immediate: true })
} else {
    isFacilitySectionInitialized.value = true
}

onUnmounted(() => {
    // A load still in flight must not fill the next screen or leave the loader on.
    facilitySectionLoads++
    if (loadsFromRoute) {
        facilityStore.cancelSelectedFacilityLoad()
        loadingStore.setIsLoading(false)
    }
    moderationSubmissionUnsavedStore.registerEditFormTryLeave(null)
})
</script>
