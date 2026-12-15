<template>
    <fieldset
        class="mb-3 flex flex-col gap-3"
        data-testid="mod-facility-section-care-services"
    >
        <legend class="mb-2 text-sm font-medium text-primary-text">
            {{ t('modFacilitySection.careServicesLabel') }}
            <ModOptionalMark />
        </legend>
        <p class="m-0 text-sm text-primary-text-muted">
            {{ t('modFacilitySection.careServicesHint') }}
        </p>
        <div class="flex flex-wrap gap-x-4 gap-y-2">
            <label
                v-for="service in CARE_SERVICES"
                :key="service"
                class="flex items-center gap-2 text-sm text-primary-text"
            >
                <input
                    :data-testid="`mod-facility-section-care-service-${service}`"
                    type="checkbox"
                    :checked="services.includes(service)"
                    :disabled="!isEditing || saving"
                    @change="onServiceChange(service, $event)"
                >
                <span>{{ t(CARE_SERVICE_LABEL_KEYS[service]) }}</span>
            </label>
        </div>
    </fieldset>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { CareService } from '@findadoc/graphql'
import { CARE_SERVICES } from '@findadoc/utils'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import { CARE_SERVICE_LABEL_KEYS, toggleCareService } from '@findadoc/web-base/utils/careServices'
import { useFacilitiesStore } from '~/stores/facilitiesStore'

/**
 * Services the facility offers that are not departments. Unchecked is unknown, not "does not
 * offer". The hint tells the moderator to record a service only from the clinic's site or a call.
 */
const { t } = useI18n()
const isEditing = useModerationFormEditing()
const facilitiesStore = useFacilitiesStore()
// Locked while an update is in flight: the refill from its response would drop a later tick.
const saving = computed(() => facilitiesStore.facilityUpdateInFlight)

const services = defineModel<CareService[]>({ required: true })

function onServiceChange(service: CareService, event: Event) {
    const checked = event.target instanceof HTMLInputElement && event.target.checked
    services.value = toggleCareService(services.value, service, checked)
}
</script>
