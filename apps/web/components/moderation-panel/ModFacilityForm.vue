<template>
    <ModAccordion
        tone="facility"
        class="mod-facility-location-section"
        :title="t('modFacilitySection.locationHeading')"
    >
        <div class="flex flex-col gap-4">
            <ModFacilityLocationKind v-model="fields.online" />
            <div
                v-if="!fields.online"
                class="mod-form-grid"
            >
                <ModInputField
                    v-model="fields.googlemapsURL"
                    data-testid="mod-facility-section-google-maps"
                    :label="t('modFacilitySection.labelFacilityGoogleMapsUrl')"
                    type="url"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityGoogleMapsUrl')"
                    class="mod-span-2"
                    :required="true"
                    :input-validation-check="validateGoogleMapsUrlInput"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityGoogleMapsUrl')"
                />
                <ModMapsLinkTools
                    :url="fields.googlemapsURL"
                    :current="mapsFillCurrent"
                    @apply="applyMapsFill"
                />
                <ExistingFacilityNotice
                    v-if="shownFacilityMatch"
                    class="mod-span-2"
                    :facility="shownFacilityMatch"
                    test-id="mod-facility-existing-place"
                    possible
                >
                    <button
                        v-if="existingFacility !== undefined"
                        type="button"
                        class="btn btn-secondary btn-sm w-fit"
                        data-testid="mod-use-existing-facility"
                        @click="emit('useExistingFacility')"
                    >
                        {{ t('modSubmissionForm.useExistingFacility') }}
                    </button>
                </ExistingFacilityNotice>
            </div>
        </div>
    </ModAccordion>
    <ModAccordion
        tone="facility"
        class="mod-facility-section"
        :title="t('modFacilitySection.contactInformation')"
    >
        <div class="mod-form-grid">
            <ModInputField
                v-model="fields.nameEn"
                data-testid="mod-facility-section-nameEn"
                v-bind="filledFrom('nameEn')"
                :label="t('modFacilitySection.labelFacilityNameEn')"
                type="text"
                :placeholder="t('modFacilitySection.placeholderTextFacilityNameEn')"
                :required="true"
                :input-validation-check="validateNameEn"
                :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityNameEn')"
            />
            <ModInputField
                v-model="fields.nameJa"
                data-testid="mod-facility-section-nameJa"
                v-bind="filledFrom('nameJa')"
                :label="t('modFacilitySection.labelFacilityNameJa')"
                type="text"
                :placeholder="t('modFacilitySection.placeholderTextFacilityNameJa')"
                :required="true"
                :input-validation-check="validateNameJa"
                :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityNameJa')"
            />
            <ModInputField
                v-model="fields.phone"
                data-testid="mod-facility-section-phone"
                :label="t('modFacilitySection.labelFacilityPhoneNumber')"
                type="tel"
                :placeholder="t('modFacilitySection.placeholderTextFacilityPhoneNumber')"
                :required="true"
                :input-validation-check="validatePhoneNumber"
                :normalize-on-blur="normalizePhoneInput"
                :invalid-input-error-message="t(formErrorKey.invalidPhone)"
            />
            <ModInputField
                v-model="fields.email"
                data-testid="mod-facility-section-email"
                :label="t('modFacilitySection.labelFacilityEmail')"
                type="email"
                :placeholder="t('modFacilitySection.placeholderTextFacilityEmail')"
                :required="false"
                :input-validation-check="validateEmail"
                :invalid-input-error-message="t(formErrorKey.invalidEmail)"
            />
            <ModInputField
                v-model="fields.website"
                data-testid="mod-facility-section-website"
                :label="t('modFacilitySection.labelFacilityWebsite')"
                type="url"
                :placeholder="t('modFacilitySection.placeholderTextFacilityWebsite')"
                class="mod-span-2"
                :required="false"
                :input-validation-check="validateWebsite"
                :invalid-input-error-message="t(formErrorKey.invalidWebsite)"
            />
        </div>
    </ModAccordion>
    <ModAccordion
        v-if="!fields.online"
        tone="facility"
        class="mod-facility-address-section"
        :title="t('modFacilitySection.addresses')"
    >
        <div class="mod-form-grid">
            <ModInputField
                v-model="fields.postalCode"
                data-testid="mod-facility-section-postalCode"
                v-bind="filledFrom('postalCode')"
                :label="t('modFacilitySection.labelFacilityPostalCode')"
                type="text"
                inputmode="numeric"
                :placeholder="t('modFacilitySection.placeholderTextFacilityPostalCode')"
                :required="true"
                :input-validation-check="validatePostalCode"
                :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityPostalCode')"
            />
            <ModPrefectureSelect
                :id="`${idPrefix}-prefecture`"
                v-bind="filledFrom('prefecture')"
                :prefecture-en="fields.prefectureEn"
                :prefecture-ja="fields.prefectureJa"
                @change="onPrefecture"
            />
            <ModFacilityCityField
                :id="`${idPrefix}-city`"
                class="mod-span-2"
                v-bind="filledFrom('city')"
                :prefecture-en="fields.prefectureEn"
                :city="fields"
                @pick="onCityPick"
                @suggest="onCitySuggest"
            />
            <ModInputField
                v-model="fields.addressLine1En"
                data-testid="mod-facility-section-addressLine1En"
                v-bind="filledFrom('addressLine1En')"
                :label="t('modFacilitySection.labelFacilityAddressLine1En')"
                type="text"
                :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine1En')"
                :required="true"
                :input-validation-check="validateAddressLineEn"
                :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityAddressLine1En')"
            />
            <ModInputField
                v-model="fields.addressLine1Ja"
                data-testid="mod-facility-section-addressLine1Ja"
                v-bind="filledFrom('addressLine1Ja')"
                :label="t('modFacilitySection.labelFacilityAddressLine1Ja')"
                type="text"
                :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine1Ja')"
                :required="true"
                :input-validation-check="validateAddressLineJa"
                :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityAddressLine1Ja')"
            />
            <ModInputField
                v-model="fields.addressLine2En"
                data-testid="mod-facility-section-addressLine2En"
                :label="t('modFacilitySection.labelFacilityAddressLine2En')"
                type="text"
                :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine2En')"
                :required="false"
            />
            <ModInputField
                v-model="fields.addressLine2Ja"
                data-testid="mod-facility-section-addressLine2Ja"
                :label="t('modFacilitySection.labelFacilityAddressLine2Ja')"
                type="text"
                :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine2Ja')"
                :required="false"
            />
        </div>
    </ModAccordion>
    <ModAccordion
        v-if="!fields.online"
        tone="facility"
        class="google-maps-section"
        :title="t('modFacilitySection.mapPinHeading')"
    >
        <div class="mod-form-grid">
            <ModInputField
                v-model="fields.mapLatitude"
                data-testid="mod-facility-section-mapLatitude"
                v-bind="filledFrom('pin')"
                :label="t('modFacilitySection.labelFacilityMapLatitude')"
                type="text"
                inputmode="decimal"
                :placeholder="t('modFacilitySection.placeholderTextFacilityMapLatitude')"
                :required="true"
                :input-validation-check="validateFloat"
                :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityMapLatitude')"
            />
            <ModInputField
                v-model="fields.mapLongitude"
                data-testid="mod-facility-section-mapLongitude"
                v-bind="filledFrom('pin')"
                :label="t('modFacilitySection.labelFacilityMapLongitude')"
                type="text"
                inputmode="decimal"
                :placeholder="t('modFacilitySection.placeholderTextFacilityMapLongitude')"
                :required="true"
                :input-validation-check="validateFloat"
                :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityMapLongitude')"
            />
        </div>
        <ModFacilityPlaceConfirm v-if="isEditFacilityScreen" />
    </ModAccordion>
    <template v-if="showsFacilityFacts">
        <ModJapaneseInsuranceField
            v-model:choice="fields.japaneseInsurance"
            v-model:source="fields.japaneseInsuranceSource"
        />
        <ModPaymentOptionsField v-model="fields.paymentOptions" />
        <ModOpeningHoursField v-model="fields.openingHours" />
        <ModAdditionalInfoField
            v-model:english="fields.additionalInfoEn"
            v-model:japanese="fields.additionalInfoJa"
        />
        <ModSupportedLanguagesField v-model="fields.supportedLanguages" />
        <ModCareServicesField v-model="fields.careServices" />
        <ModFacilityVerificationField
            v-if="isEditFacilityScreen"
            v-model="fields.verificationStatus"
            :online="fields.online"
            :can-confirm="canConfirmFacility(fields)"
        />
    </template>
    <ModAccordion
        v-if="showsFacilityFacts"
        tone="facility"
        class="mod-facility-professionals-section"
        :title="t('modFacilitySection.professionalsHeading')"
    >
        <ModFacilityProfessionalsField
            v-model="fields.healthProfessionalsRelations"
            :linked-ids="fields.healthcareProfessionalIds"
        />
    </ModAccordion>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useModerationScreenStore } from '~/stores/moderationScreenStore'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import {
    normalizePhoneInput,
    validateAddressLineEn,
    validateAddressLineJa,
    validateEmail,
    validateFloat,
    validateGoogleMapsUrlInput,
    validateNameEn,
    validateNameJa,
    validatePhoneNumber,
    validatePostalCode,
    validateWebsite
} from '@findadoc/web-base/utils/formValidations'
import { formErrorKey } from '@findadoc/web-base/utils/formErrorMessage'
import type { CityOption } from '@findadoc/web-base/utils/cityOptions'
import { cityAfterPick, type SavedFacilityAddress } from '~/utils/facilityFormLocation'
import { canConfirmFacility } from '~/utils/facilityVerification'
import {
    mapsFilledFieldsUnchanged,
    type FacilityMapsFillTarget,
    type MapsFillField
} from '~/utils/mapsAutofill'
import { useExistingFacilityMatch } from '~/composables/useExistingFacilityMatch'
import type { ExistingFacilityMatch } from '@findadoc/web-base/utils/existingFacility'
import ModFacilityCityField from '~/components/moderation-panel/ModFacilityCityField.vue'
import ModFacilityLocationKind from '~/components/moderation-panel/ModFacilityLocationKind.vue'
import ModFacilityProfessionalsField from '~/components/moderation-panel/ModFacilityProfessionalsField.vue'
import ModPrefectureSelect from '~/components/moderation-panel/ModPrefectureSelect.vue'

/**
 * The facility form for create and edit, in the order a moderator enters a clinic: where it is
 * (physical or online, then the Maps link), its name and contact, the address, the map pin,
 * the facts a clinic confirms, and its professionals.
 */
const props = defineProps<{
    mode: 'create' | 'edit'
    /** Set by the submission form, which owns the lookup. Undefined means this form looks it up. */
    existingFacility?: ExistingFacilityMatch | null
}>()

const emit = defineEmits<{
    useExistingFacility: []
}>()

const { t } = useI18n()
const facilityStore = useFacilitiesStore()
const moderationScreenStore = useModerationScreenStore()

const fields = computed(() => props.mode === 'create'
    ? facilityStore.createFacilityFields
    : facilityStore.facilitySectionFields)
const idPrefix = `mod-${props.mode}-facility-section`
const isEditFacilityScreen = computed(() => props.mode === 'edit'
  && moderationScreenStore.editFacilityScreenIsActive()
  && !moderationScreenStore.editSubmissionScreenIsActive())
// A submission holds only the facility's name, contact, and location. The rest is entered on the facility.
const showsFacilityFacts = computed(() => props.mode === 'create' || isEditFacilityScreen.value)

/** The saved address of the facility being edited, so clearing a city pick brings back its saved city. */
const savedAddress = computed<SavedFacilityAddress | null>(() => {
    const saved = isEditFacilityScreen.value ? facilityStore.selectedFacilityData : undefined
    if (!saved?.contact?.address) {
        return null
    }
    return { ...saved.contact.address, cityId: saved.cityId ?? null }
})

const matchUrl = computed(() => moderationScreenStore.editSubmissionScreenIsActive() ? '' : fields.value.googlemapsURL)
const { match: matchedFacility } = useExistingFacilityMatch(
    matchUrl,
    () => props.mode === 'edit' ? facilityStore.selectedFacilityId : undefined
)
const shownFacilityMatch = computed(() => (props.existingFacility === undefined
    ? matchedFacility.value
    : props.existingFacility))

const mapsFillCurrent = computed<FacilityMapsFillTarget>(() => ({
    nameEn: fields.value.nameEn,
    nameJa: fields.value.nameJa,
    postalCode: fields.value.postalCode,
    prefectureEn: fields.value.prefectureEn,
    prefectureJa: fields.value.prefectureJa,
    cityId: fields.value.cityId,
    cityEn: fields.value.cityEn,
    cityJa: fields.value.cityJa,
    addressLine1En: fields.value.addressLine1En,
    addressLine1Ja: fields.value.addressLine1Ja,
    mapLatitude: fields.value.mapLatitude,
    mapLongitude: fields.value.mapLongitude
}))

// What Fill from Maps wrote. A field stays highlighted until the moderator changes it.
const mapsFilled = ref<Partial<FacilityMapsFillTarget>>({})
const highlighted = computed(() => new Set(mapsFilledFieldsUnchanged(mapsFilled.value, mapsFillCurrent.value)))

watch(() => facilityStore.selectedFacilityId, () => {
    mapsFilled.value = {}
})

function filledFrom(field: MapsFillField) {
    return highlighted.value.has(field)
        ? { class: 'rounded-lg bg-primary/5 ring-2 ring-primary/50', 'data-filled-from-maps': 'true' }
        : {}
}

function applyMapsFill(patch: Partial<FacilityMapsFillTarget>) {
    Object.assign(fields.value, patch)
    mapsFilled.value = { ...mapsFilled.value, ...patch }
}

function onPrefecture(prefecture: { prefectureEn: string, prefectureJa: string }) {
    Object.assign(fields.value, prefecture)
    // A city belongs to one prefecture, so a new prefecture needs a new pick.
    Object.assign(fields.value, cityAfterPick(null, prefecture, savedAddress.value))
}

function onCityPick(city: CityOption | null) {
    Object.assign(fields.value, cityAfterPick(city, fields.value, savedAddress.value))
}

function onCitySuggest(city: CityOption & { prefectureJa: string }) {
    const prefecture = { prefectureEn: city.prefectureEn, prefectureJa: city.prefectureJa }
    Object.assign(fields.value, prefecture, cityAfterPick(city, prefecture))
}
</script>
