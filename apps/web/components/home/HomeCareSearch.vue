<template>
    <!--
        The homepage's typed search. Its own chunk, loaded only once a visitor picks "Type what you
        need", so the homepage does not ship the matcher and the symptom list to everyone.
    -->
    <div class="flex min-w-0 flex-col gap-2">
        <SearchCareSearch
            :choices="careSearchChoices"
            :facilities="directory.data.value?.facilities ?? []"
            :directory-loading="directoryLoading"
            :directory-error="directoryError"
            test-id-prefix="home"
            @pick="pickCare"
            @retry="directory.refetch()"
        />
        <!-- The picked care goes to /search with the rest of the form. -->
        <div
            v-if="pickedCare"
            data-testid="home-care-picked"
            class="flex flex-wrap items-center gap-2 text-sm"
        >
            <span class="text-primary-text">{{ t('search.careSearchPicked', { care: pickedCare.label }) }}</span>
            <button
                type="button"
                data-testid="home-care-picked-remove"
                class="font-medium text-primary underline-offset-2 hover:underline"
                @click="pickedCare = undefined"
            >
                {{ t('search.careSearchRemove') }}
            </button>
            <input
                v-for="(value, key) in pickedCare.query"
                :key="key"
                type="hidden"
                :name="key"
                :value="value"
            >
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { navigateTo } from '#imports'
import type { Specialty } from '@findadoc/graphql'
import { CARE_SERVICES } from '@findadoc/utils'
import SearchCareSearch from '~/components/search/SearchCareSearch.vue'
import { useSearchDirectoryQuery } from '@findadoc/web-base/composables/useSearchDirectoryQuery'
import { useLocaleLink } from '~/composables/useLocaleLink'
import { useUmami } from '~/composables/useUmamiTracking'
import { useSpecialtiesStore } from '~/stores/specialtiesStore'
import { facilityPath } from '@findadoc/web-base/utils/clinicPath'
import { CARE_SERVICE_LABEL_KEYS } from '@findadoc/web-base/utils/careServices'
import { availableSpecialtyOptions } from '~/utils/directoryCoverage'
import { buildSearchQuery, offeredCare } from '@findadoc/web-base/utils/searchDirectory'
import { careAreaOptions } from '@findadoc/web-base/utils/specialtyPicker'
import { CATEGORY_LABEL_KEYS } from '@findadoc/web-base/utils/specialtyLabelKeys'
import {
    CARE_SUGGESTION_KIND,
    careFilterForSuggestion,
    splitSearchWords,
    type CareSearchChoices,
    type PickedCare,
    type CareSuggestion
} from '~/utils/careSearch'

const props = defineProps<{
    /** The country-wide coverage the card already has, used until the directory loads. */
    availableSpecialties: readonly Specialty[] | undefined
}>()

const { t } = useI18n()
const { linkTo } = useLocaleLink()
const { track } = useUmami()
const specialtiesStore = useSpecialtiesStore()

// Mounted only once the box is chosen, so the directory loads for those visitors only.
const directory = useSearchDirectoryQuery()
// The same rule as /search: loading while there is no directory and a request runs, failed once retries stop.
const hasDirectory = computed(() => directory.data.value !== undefined)
const directoryLoading = computed(() => !hasDirectory.value && (directory.isPending.value || directory.isFetching.value))
const directoryError = computed(() => !hasDirectory.value && directory.isError.value && !directory.isFetching.value)
const offered = computed(() => {
    const data = directory.data.value
    return data ? offeredCare(data.facilities, data.professionals, {}) : undefined
})

/* The care the whole directory offers, so a pick on the homepage never leads to an empty list. */
const careSearchChoices = computed((): CareSearchChoices => {
    const specialties = offered.value?.specialties ?? props.availableSpecialties
    const services = offered.value?.services ?? new Set()
    return {
        areas: careAreaOptions(code => t(CATEGORY_LABEL_KEYS[code]), specialties, services, undefined)
            .map(option => ({ code: option.code, label: option.displayText })),
        specialties: availableSpecialtyOptions(specialtiesStore.specialtyDisplayOptions, specialties, '')
            .map(option => ({ code: option.code, label: option.displayText })),
        services: CARE_SERVICES.filter(code => services.has(code))
            .map(code => ({ code, label: t(CARE_SERVICE_LABEL_KEYS[code]) })),
        symptomLabel: key => t(`symptoms.${key}`),
        symptomWords: key => splitSearchWords(t(`symptomSearchWords.${key}`))
    }
})

// Held by the card, so switching to the list and back keeps the pick.
const pickedCare = defineModel<PickedCare | undefined>('picked')

/** Care waits for the Search button with the other fields; a clinic opens its page. */
function pickCare(suggestion: CareSuggestion) {
    track('Care search picked', { kind: suggestion.kind })
    if (suggestion.kind === CARE_SUGGESTION_KIND.CLINIC) {
        void navigateTo(linkTo(facilityPath(suggestion.facility)))
        return
    }
    pickedCare.value = { label: suggestion.label, query: buildSearchQuery(careFilterForSuggestion(suggestion, undefined)) }
}
</script>
