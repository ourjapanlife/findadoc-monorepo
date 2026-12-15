<template>
    <div class="flex min-w-0 flex-col gap-2">
        <ModCityPicker
            :id="id"
            :label="t('modFacilitySection.labelFacilityCity')"
            :hint="t('modFacilitySection.cityWardHint')"
            :prefecture-en="prefectureEn"
            :city-id="city.cityId"
            test-id="mod-facility-section-city"
            :required="pickRequired"
            @select="picked => emit('pick', picked)"
        />
        <p
            v-if="unverified"
            class="rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm text-primary-text"
            role="status"
            data-testid="mod-facility-section-city-unverified"
        >
            {{ t('modFacilitySection.cityUnverified', { city: unverifiedCityLabel(city) }) }}
        </p>
        <details
            class="mod-edit-only"
            data-testid="mod-facility-city-cant-find"
        >
            <summary class="cursor-pointer text-sm font-medium text-primary">
                {{ t('modFacilitySection.cityCantFind') }}
            </summary>
            <ModCitySuggest
                :id="`${id}-suggest`"
                class="mt-2"
                test-id="mod-facility-city-suggest"
                @select="onSuggest"
            />
        </details>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { CityOption } from '@findadoc/web-base/utils/cityOptions'
import {
    cityPickRequired,
    hasUnverifiedCity,
    unverifiedCityLabel,
    type FacilityCityFields
} from '~/utils/facilityFormLocation'
import ModCityPicker from '~/components/moderation-panel/ModCityPicker.vue'
import ModCitySuggest from '~/components/moderation-panel/ModCitySuggest.vue'

/**
 * The facility's city: one searchable list of the prefecture's official cities, with Google's
 * city search as a fallback. A city saved as text with no official row is flagged for a pick.
 */
const props = defineProps<{
    id: string
    prefectureEn: string
    city: FacilityCityFields
}>()

const emit = defineEmits<{
    pick: [city: CityOption | null]
    suggest: [city: CityOption & { prefectureJa: string }]
}>()

const { t } = useI18n()
const unverified = computed(() => hasUnverifiedCity(props.city))
const pickRequired = computed(() => cityPickRequired(props.city))

/** A Google suggestion with no official row leaves the current city alone. ModCitySuggest says why. */
function onSuggest(city: (CityOption & { prefectureJa: string }) | null) {
    if (city) {
        emit('suggest', city)
    }
}
</script>
