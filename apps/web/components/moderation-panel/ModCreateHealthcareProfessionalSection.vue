<template>
    <div class="mod-sheet">
        <ModFormKind
            kind="healthcare"
            :label="t('modDashboardLeftNav.healthcareProfessionals')"
        />
        <ModAccordion
            tone="healthcare"
            class="mod-healthcare-professional-section"
            :title="t('modHealthcareProfessionalSection.healthcareProfessionalNameHeading')"
        >
            <ModProfessionalNamesEditor v-model="createHealthcareProfessionalSectionFields.names" />
        </ModAccordion>
        <ModAccordion
            tone="healthcare"
            :title="t('modHealthcareProfessionalSection.healthcareProfessionalMedicalInfoHeading')"
        >
            <div class="mod-form-grid">
                <ModProfessionalLicenseFields
                    v-if="createHealthcareProfessionalSectionFields.degrees"
                    v-model:degrees="createHealthcareProfessionalSectionFields.degrees"
                />
                <ModSpecialtyPicker
                    v-if="createHealthcareProfessionalSectionFields.specialties"
                    v-model="createHealthcareProfessionalSectionFields.specialties"
                    test-id="mod-healthcare-professional-section-specialties"
                />
                <ModProfessionalGenderField v-model="createGender" />
                <div class="mod-picker">
                    <label
                        :for="languagesField.id"
                        class="field-label"
                    >
                        {{ t("modHealthcareProfessionalSection.selectLocales") }}
                    </label>
                    <ModSearchBar
                        v-if="createHealthcareProfessionalSectionFields.spokenLanguages"
                        v-model="createHealthcareProfessionalSectionFields.spokenLanguages"
                        :input-id="languagesField.id"
                        :invalid="languagesField.visibleError.value !== undefined"
                        :described-by="languagesField.controlAttributes.value['aria-describedby']"
                        data-testid="mod-healthcare-professional-section-spoken-locales"
                        :place-holder-text="t('modHealthcareProfessionalSection.placeholderTextLocales')"
                        :no-match-text="t('modHealthcareProfessionalSection.noLocalesWereFound')"
                        :fields-to-display-callback="localesToDisplayCallback"
                        :default-suggestions="[...SPOKEN_LANGUAGE_CHOICES]"
                        @search-input-change="handleLocaleInputChange"
                    />
                    <ModFieldError
                        :id="languagesField.errorId"
                        :message="languagesField.visibleError.value"
                    />
                    <ModTokenList
                        :labels="spokenLanguageLabels"
                        removable
                        :input-id="languagesField.id"
                        @remove="removeSpokenLanguage"
                    />
                </div>
                <NoteInputField
                    v-model="createHealthcareProfessionalSectionFields.additionalInfoForPatients!"
                    class="mod-span-2"
                    :label="t('modHealthcareProfessionalSection.labelAdditionalNotesForPatients')"
                    :placeholder="t('modHealthcareProfessionalSection.placeholderAdditionalNotesForPatients')"
                    :required="false"
                />
            </div>
        </ModAccordion>
        <ModAccordion
            tone="healthcare"
            :title="t('modHealthcareProfessionalSection.facilities')"
        >
            <ModLinkedFacilities
                v-model="createHealthcareProfessionalSectionFields.facilityIds"
                data-test-id="mod-healthcare-professional-section-facilities"
                :suggestions="facilitiesStore.facilityData"
                :place-holder-text="t('modHealthcareProfessionalSection.placeholderTextFacilitySearchBar')"
                :no-match-text="t('modHealthcareProfessionalSection.noFacilitiesWereFound')"
                :empty-text="t('modHealthcareProfessionalSection.noFacilitiesLinked')"
                :remove-label="facilityRemoveLabel"
            />
        </ModAccordion>
    </div>
</template>

<script lang="ts" setup>
import { useLoadingStore } from '@findadoc/web-base/stores/loadingStore'
import { computed, type Ref } from 'vue'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import { useLocaleStore } from '@findadoc/web-base/stores/localeStore'
import { Gender, type Locale } from '@findadoc/graphql'
import { SPOKEN_LANGUAGE_CHOICES, spokenLanguageMatches } from '~/utils/spokenLanguagePicker'
import { withoutIndex } from '~/utils/moderationSearchUtils'
import { useI18n } from '#imports'
import { useModerationFormField } from '~/composables/useModerationFormValidation'
import ModFieldError from '~/components/moderation-panel/ModFieldError.vue'

const { t } = useI18n()

const loadingStore = useLoadingStore()
loadingStore.setIsLoading(true)

const localesStore = useLocaleStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()
const facilitiesStore = useFacilitiesStore()
await facilitiesStore.getFacilities() // Fix a bug where facilities disappear after the user refreshes the page

const createHealthcareProfessionalSectionFields = healthcareProfessionalsStore.createHealthcareProfessionalSectionFields
// The input type allows an omitted gender; the form always holds one, starting at Unknown.
const createGender = computed({
    get: () => createHealthcareProfessionalSectionFields.gender ?? Gender.Unknown,
    set: (value: Gender) => {
        createHealthcareProfessionalSectionFields.gender = value
    }
})
const spokenLanguageLabels = computed(() =>
    (createHealthcareProfessionalSectionFields.spokenLanguages ?? [])
        .map(locale => localesStore.formatLanguageCodeToSimpleText(locale)))
const languagesField = useModerationFormField({
    id: 'locales',
    label: () => t('modHealthcareProfessionalSection.selectLocales'),
    required: true,
    error: () => (createHealthcareProfessionalSectionFields.spokenLanguages?.length ?? 0) > 0
        ? undefined
        : t('modInputField.chooseAtLeastOne')
})
const facilityRemoveLabel = (name: string) =>
    t('modHealthcareProfessionalSection.removeFacility', { name })

const handleLocaleInputChange = (filteredItems: Ref<Locale[]>, inputValue: string) => {
    if (!inputValue) {
        filteredItems.value = [...SPOKEN_LANGUAGE_CHOICES]
        return
    }

    filteredItems.value = spokenLanguageMatches(localesStore.getLocaleByNameInput(inputValue))
}

const localesToDisplayCallback = (locale: Locale) => [localesStore.formatLanguageCodeToSimpleText(locale)]

function removeSpokenLanguage(index: number) {
    createHealthcareProfessionalSectionFields.spokenLanguages = withoutIndex(
        createHealthcareProfessionalSectionFields.spokenLanguages ?? [],
        index
    )
}
</script>
