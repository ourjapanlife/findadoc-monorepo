<template>
    <Loader />
    <div
        v-if="isFacilitySectionInitialized"
        class="mod-sheet"
    >
        <ModFormKind
            kind="facility"
            :label="t('modFacilitySection.facilityHeading')"
        />
        <ModFacilityForm mode="create" />
    </div>
</template>

<script lang="ts" setup>
import { type Ref, ref, onBeforeMount, nextTick } from 'vue'
import { useModerationScreenStore, ModerationScreen } from '~/stores/moderationScreenStore'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { useLoadingStore } from '@findadoc/web-base/stores/loadingStore'
import ModFacilityForm from '~/components/moderation-panel/ModFacilityForm.vue'

const { t } = useI18n()

const loadingStore = useLoadingStore()
loadingStore.setIsLoading(true)

const moderationScreenStore = useModerationScreenStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()

const isFacilitySectionInitialized: Ref<boolean> = ref(false)

onBeforeMount(async () => {
    isFacilitySectionInitialized.value = false

    // Wait for the route to be fully resolved
    await nextTick()

    moderationScreenStore.setActiveScreen(ModerationScreen.CreateFacility)

    // The professional search starts from the first page of the directory.
    if (!healthcareProfessionalsStore.healthcareProfessionalsData.length) {
        await healthcareProfessionalsStore.getHealthcareProfessionals()
    }

    await nextTick()
    isFacilitySectionInitialized.value = true
    loadingStore.setIsLoading(false)
})
</script>
