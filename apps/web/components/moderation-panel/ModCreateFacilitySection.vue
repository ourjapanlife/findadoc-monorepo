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
        <ModAccordion
            tone="facility"
            class="mod-facility-section"
            :title="t('modFacilitySection.contactInformation')"
        >
            <div class="mod-form-grid">
                <ModInputField
                    v-model="facilityStore.createFacilityFields.nameEn"
                    data-testid="mod-facility-section-nameEn"
                    :label="t('modFacilitySection.labelFacilityNameEn')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityNameEn')"
                    :required="true"
                    :input-validation-check="validateNameEn"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityNameEn')"
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.nameJa"
                    data-testid="mod-facility-section-nameJa"
                    :label="t('modFacilitySection.labelFacilityNameJa')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityNameJa')"
                    :required="true"
                    :input-validation-check="validateNameJa"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityNameJa')"
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.contact.phone"
                    data-testid="mod-facility-section-phone"
                    :label="t('modFacilitySection.labelFacilityPhoneNumber')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityPhoneNumber')"
                    :required="true"
                    :input-validation-check="validatePhoneNumber"
                    :normalize-on-blur="normalizePhoneInput"
                    :invalid-input-error-message="t(formErrorKey.invalidPhone)"
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.contact.email"
                    data-testid="mod-facility-section-email"
                    :label="t('modFacilitySection.labelFacilityEmail')"
                    type="email"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityEmail')"
                    :required="false"
                    :input-validation-check="validateEmail"
                    :invalid-input-error-message="t(formErrorKey.invalidEmail)"
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.contact.website"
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
        <label class="mb-3 flex items-start gap-2 text-sm text-primary-text">
            <input
                v-model="facilityStore.createFacilityFields.online"
                data-testid="mod-facility-section-online"
                class="mt-1"
                type="checkbox"
            >
            <span>
                <span class="font-medium">{{ t('modFacilitySection.onlineLabel') }}</span>
                <span class="mt-1 block text-primary-text-muted">{{ t('modFacilitySection.onlineHint') }}</span>
            </span>
        </label>
        <ModJapaneseInsuranceField
            v-model:choice="facilityStore.createFacilityFields.japaneseInsurance"
            v-model:source="facilityStore.createFacilityFields.japaneseInsuranceSource"
        />
        <ModPaymentOptionsField v-model="facilityStore.createFacilityFields.paymentOptions" />
        <ModOpeningHoursField v-model="facilityStore.createFacilityFields.openingHours" />
        <ModAdditionalInfoField
            v-model:english="facilityStore.createFacilityFields.additionalInfoEn"
            v-model:japanese="facilityStore.createFacilityFields.additionalInfoJa"
        />
        <ModSupportedLanguagesField
            v-model="facilityStore.createFacilityFields.supportedLanguages"
        />
        <ModAccordion
            v-if="!facilityStore.createFacilityFields.online"
            tone="facility"
            class="mod-facility-address-section"
            :title="t('modFacilitySection.addresses')"
        >
            <ModInputField
                v-model="facilityStore.createFacilityFields.contact.address.postalCode"
                data-testid="mod-facility-section-postalCode"
                :label="t('modFacilitySection.labelFacilityPostalCode')"
                type="text"
                :placeholder="t('modFacilitySection.placeholderTextFacilityPostalCode')"
                :required="true"
                :input-validation-check="validatePostalCode"
                :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityPostalCode')"
            />
            <p
                class="field-error"
                :class="isPrefectureNameMismatch ? '' : 'invisible'"
                :role="isPrefectureNameMismatch ? 'alert' : undefined"
            >
                {{ t('modFacilitySection.inputErrorMessagePrefectureMismatch') }}
            </p>
            <div class="mod-form-grid">
                <div class="min-w-0">
                    <label
                        for="mod-create-facility-section-prefecture-select-en"
                        class="field-label"
                    >
                        {{ t('modFacilitySection.labelFacilityPrefectureEn') }}
                    </label>
                    <select
                        id="mod-create-facility-section-prefecture-select-en"
                        v-model="facilityStore.createFacilityFields.contact.address.prefectureEn"
                        data-testid="mod-facility-section-prefectureEn"
                        name="prefecture-japan-en"
                        class="field"
                        @change="onCreatePrefectureEn"
                    >
                        <option
                            v-for="(prefecture, index) in listPrefectureJapanEn"
                            :key="index"
                        >
                            {{ prefecture }}
                        </option>
                    </select>
                </div>
                <div class="min-w-0">
                    <label
                        for="mod-create-facility-section-prefecture-select-ja"
                        class="field-label"
                    >
                        {{ t('modFacilitySection.labelFacilityPrefectureJa') }}
                    </label>
                    <select
                        id="mod-create-facility-section-prefecture-select-ja"
                        v-model="facilityStore.createFacilityFields.contact.address.prefectureJa"
                        data-testid="mod-facility-section-prefectureJa"
                        name="prefecture-japan-ja"
                        class="field"
                        @change="onCreatePrefectureJa"
                    >
                        <option
                            v-for="(prefecture, index) in listPrefectureJapanJa"
                            :key="index"
                        >
                            {{ prefecture }}
                        </option>
                    </select>
                </div>
            </div>
            <ModCitySuggest
                id="mod-create-facility-city-suggest"
                class="mt-4"
                test-id="mod-facility-city-suggest"
                @select="applySuggestedCreateCity"
            />
            <div class="mod-form-grid mt-4 items-end">
                <ModCityPicker
                    id="mod-create-facility-section-city"
                    :label="t('modFacilitySection.labelFacilityCityEn')"
                    :prefecture-en="facilityStore.createFacilityFields.contact.address.prefectureEn"
                    :city-id="facilityStore.createFacilityFields.cityId"
                    test-id="mod-facility-section-cityEn"
                    required
                    @select="applyCreateCity"
                />
                <div
                    v-if="facilityStore.createFacilityFields.contact.address.cityJa"
                    class="min-w-0"
                >
                    <span class="field-label">
                        {{ t('modFacilitySection.labelFacilityCityJa') }}
                    </span>
                    <p
                        data-testid="mod-facility-section-cityJa"
                        class="chip"
                    >
                        {{ facilityStore.createFacilityFields.contact.address.cityJa }}
                    </p>
                </div>
            </div>
            <div class="mod-form-grid mt-6">
                <ModInputField
                    v-model="facilityStore.createFacilityFields.contact.address.addressLine1En"
                    data-testid="mod-facility-section-addressLine1En"
                    :label="t('modFacilitySection.labelFacilityAddressLine1En')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine1En')"
                    :required="true"
                    :input-validation-check="validateAddressLineEn"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityAddressLine1En')"
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.contact.address.addressLine1Ja"
                    data-testid="mod-facility-section-addressLine1Ja"
                    :label="t('modFacilitySection.labelFacilityAddressLine1Ja')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine1Ja')"
                    :required="true"
                    :input-validation-check="validateAddressLineJa"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityAddressLine1Ja')"
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.contact.address.addressLine2En"
                    data-testid="mod-facility-section-addressLine2En"
                    :label="t('modFacilitySection.labelFacilityAddressLine2En')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine2En')"
                    :required="false"
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.contact.address.addressLine2Ja"
                    data-testid="mod-facility-section-addressLine2Ja"
                    :label="t('modFacilitySection.labelFacilityAddressLine2Ja')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine2Ja')"
                    :required="false"
                />
            </div>
        </ModAccordion>
        <ModAccordion
            v-if="!facilityStore.createFacilityFields.online"
            tone="facility"
            class="google-maps-section"
            :title="t('modFacilitySection.googleMapsInformation')"
        >
            <div class="mod-form-grid">
                <ModInputField
                    v-model="facilityStore.createFacilityFields.contact.googleMapsUrl"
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
                    :url="facilityStore.createFacilityFields.contact.googleMapsUrl"
                    :current="mapsFillCurrent"
                    @apply="applyMapsFill"
                />
                <ExistingFacilityNotice
                    v-if="matchedFacility"
                    class="mod-span-2"
                    :facility="matchedFacility"
                    test-id="mod-facility-existing-place"
                    possible
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.mapLatitude"
                    data-testid="mod-facility-section-mapLatitude"
                    :label="t('modFacilitySection.labelFacilityMapLatitude')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityMapLatitude')"
                    :required="true"
                    :input-validation-check="validateFloat"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityMapLatitude')"
                />
                <ModInputField
                    v-model="facilityStore.createFacilityFields.mapLongitude"
                    data-testid="mod-facility-section-mapLongitude"
                    :label="t('modFacilitySection.labelFacilityMapLongitude')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityMapLongitude')"
                    :required="true"
                    :input-validation-check="validateFloat"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityMapLongitude')"
                />
            </div>
        </ModAccordion>
        <ModAccordion
            v-if="moderationScreenStore.createFacilityScreenIsActive()"
            tone="facility"
            :title="t('modFacilitySection.addHealthcareProfessional')"
        >
            <ModSearchBar
                v-model="selectedHealthcareProfessionalsModel"
                data-testid="mod-facility-section-doctor-search"
                :place-holder-text="t('modFacilitySection.placeholderTextHealthcareProfessionalSearchbar')"
                :no-match-text="t('modFacilitySection.noHealthcareProfessionalFound')"
                :fields-to-display-callback="healthcareProfessionalsToDisplayCallback"
                :default-suggestions="defaultHealthcareProfessionalSuggestions"
                :searching="handleHealthcareProfessionalsInputChange.pending.value"
                @search-input-blur="handleHealthcareProfessionalsInputChange.cancel"
                @search-input-change="handleHealthcareProfessionalsInputChange"
            />
            <p
                v-show="!selectedHealthcareProfessionals.length"
                class="mt-3 text-sm text-primary-text-muted"
            >
                {{ t('modFacilitySection.noHPSelected') }}
            </p>
            <div
                v-for="(healthcareProfessional, index) in selectedHealthcareProfessionals"
                :key="`${healthcareProfessional.id}-${index}`"
            >
                <ModDashboardHealthProfessionalCard
                    :data-testid="`healthcare-professional-card-${index}`"
                    :healthcare-professional="healthcareProfessional"
                    :healthcare-professionals-related-to-facility="healthcareProfessionalsRelatedToFacility"
                    @remove="removeSelectedHealthcareProfessional"
                />
            </div>
        </ModAccordion>
    </div>
</template>

<script lang="ts" setup>
import { computed, type Ref, ref, onBeforeMount, nextTick } from 'vue'
import { useModerationScreenStore, ModerationScreen } from '~/stores/moderationScreenStore'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { useLoadingStore } from '~/stores/loadingStore'
import {
    validateAddressLineEn,
    validateAddressLineJa,
    validateNameEn,
    validateNameJa,
    normalizePhoneInput,
    validatePhoneNumber,
    validateEmail,
    validateFloat,
    validatePostalCode,
    validateWebsite
} from '~/utils/formValidations'
import type { HealthcareProfessional } from '@findadoc/graphql'
import type { CityOption } from '~/utils/cityOptions'
import { pairedPrefectureEn, pairedPrefectureJa } from '~/stores/locationsStore'
import { listPrefectureJapanEn, listPrefectureJapanJa } from '~/utils/prefectureNames'
import { checkPrefectureNameMatch } from '~/utils/facilitiesUtils'
import { useDirectoryPickerSearch } from '~/composables/useDirectoryPickerSearch'
import { formatFirstLocalizedFullName } from '~/utils/nameUtils'
import type { FacilityMapsFillTarget } from '~/utils/mapsAutofill'
import { formErrorKey } from '~/utils/formErrorMessage'
import { useExistingFacilityMatch } from '~/composables/useExistingFacilityMatch'

const { t } = useI18n()

const loadingStore = useLoadingStore()
loadingStore.setIsLoading(true)

const moderationScreenStore = useModerationScreenStore()
const facilityStore = useFacilitiesStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()

const isFacilitySectionInitialized: Ref<boolean> = ref(false)
const healthcareProfessionalsRelatedToFacility: Ref<string[]>
    = ref([])

// This keeps track of the existing healthcare professionals we are adding to the new facility
const selectedHealthcareProfessionals: Ref<HealthcareProfessional[]> = ref([])
const selectedHealthcareProfessionalsModel = computed({
    get: () => selectedHealthcareProfessionals.value,
    set: (newValue: HealthcareProfessional[]) => {
        selectedHealthcareProfessionals.value = newValue
        facilityStore.createFacilityFields.healthcareProfessionalIds
            = newValue.map(healthcareProfessional => healthcareProfessional.id)
    }
})

function removeSelectedHealthcareProfessional(id: string) {
    selectedHealthcareProfessionalsModel.value = selectedHealthcareProfessionals.value
        .filter(healthcareProfessional => healthcareProfessional.id !== id)
}

const defaultHealthcareProfessionalSuggestions: Ref<HealthcareProfessional[]> = ref([])

const handleHealthcareProfessionalsInputChange = useDirectoryPickerSearch(
    query => healthcareProfessionalsStore.searchHealthcareProfessionals(query)
)
const healthcareProfessionalsToDisplayCallback = (healthcareProfessional: HealthcareProfessional) =>
    [formatFirstLocalizedFullName(healthcareProfessional.names)]

const isPrefectureNameMismatch = computed(() => !checkPrefectureNameMatch({
    prefectureEn: facilityStore.createFacilityFields.contact.address.prefectureEn,
    prefectureJa: facilityStore.createFacilityFields.contact.address.prefectureJa
}))
const { match: matchedFacility } = useExistingFacilityMatch(
    () => facilityStore.createFacilityFields.contact.googleMapsUrl
)
const mapsFillCurrent = computed<FacilityMapsFillTarget>(() => {
    const fields = facilityStore.createFacilityFields
    return {
        nameEn: fields.nameEn,
        nameJa: fields.nameJa,
        postalCode: fields.contact.address.postalCode,
        prefectureEn: fields.contact.address.prefectureEn,
        prefectureJa: fields.contact.address.prefectureJa,
        cityId: fields.cityId,
        cityEn: fields.contact.address.cityEn,
        cityJa: fields.contact.address.cityJa,
        addressLine1En: fields.contact.address.addressLine1En,
        addressLine1Ja: fields.contact.address.addressLine1Ja,
        mapLatitude: fields.mapLatitude,
        mapLongitude: fields.mapLongitude
    }
})

function applyMapsFill(patch: Partial<FacilityMapsFillTarget>) {
    const fields = facilityStore.createFacilityFields
    if (patch.nameEn) fields.nameEn = patch.nameEn
    if (patch.nameJa) fields.nameJa = patch.nameJa
    if (patch.postalCode) fields.contact.address.postalCode = patch.postalCode
    if (patch.prefectureEn) fields.contact.address.prefectureEn = patch.prefectureEn
    if (patch.prefectureJa) fields.contact.address.prefectureJa = patch.prefectureJa
    if (patch.cityId) fields.cityId = patch.cityId
    if (patch.cityEn) fields.contact.address.cityEn = patch.cityEn
    if (patch.cityJa) fields.contact.address.cityJa = patch.cityJa
    if (patch.addressLine1En) fields.contact.address.addressLine1En = patch.addressLine1En
    if (patch.addressLine1Ja) fields.contact.address.addressLine1Ja = patch.addressLine1Ja
    if (patch.mapLatitude) fields.mapLatitude = patch.mapLatitude
    if (patch.mapLongitude) fields.mapLongitude = patch.mapLongitude
}

const onCreatePrefectureEn = () => {
    const address = facilityStore.createFacilityFields.contact.address
    const prefectureJa = pairedPrefectureJa(address.prefectureEn)
    if (prefectureJa) address.prefectureJa = prefectureJa
    clearCreateCity()
}

const onCreatePrefectureJa = () => {
    const address = facilityStore.createFacilityFields.contact.address
    const prefectureEn = pairedPrefectureEn(address.prefectureJa)
    if (prefectureEn) address.prefectureEn = prefectureEn
    clearCreateCity()
}

function clearCreateCity() {
    if (!isFacilitySectionInitialized.value) return

    facilityStore.createFacilityFields.cityId = ''
    facilityStore.createFacilityFields.contact.address.cityEn = ''
    facilityStore.createFacilityFields.contact.address.cityJa = ''
}

function applySuggestedCreateCity(city: CityOption & { prefectureJa: string }) {
    const address = facilityStore.createFacilityFields.contact.address
    address.prefectureEn = city.prefectureEn
    address.prefectureJa = city.prefectureJa
    applyCreateCity(city)
}

function applyCreateCity(city: CityOption | null) {
    const fields = facilityStore.createFacilityFields
    fields.cityId = city?.id ?? ''
    if (!city) {
        fields.contact.address.cityEn = ''
        fields.contact.address.cityJa = ''
        return
    }

    fields.contact.address.cityEn = city.nameEn
    fields.contact.address.cityJa = city.nameJa
}

onBeforeMount(async () => {
    isFacilitySectionInitialized.value = false

    const address = facilityStore.createFacilityFields.contact.address
    const prefectureJa = pairedPrefectureJa(address.prefectureEn)
    if (prefectureJa) address.prefectureJa = prefectureJa

    // Wait for the route to be fully resolved
    await nextTick()

    // Set the active screen and ensure the UI state is consistent
    moderationScreenStore.setActiveScreen(ModerationScreen.CreateFacility)

    // Fetch data first if not loaded yet
    if (!healthcareProfessionalsStore.healthcareProfessionalsData.length) {
        await healthcareProfessionalsStore.getHealthcareProfessionals()
    }

    defaultHealthcareProfessionalSuggestions.value = healthcareProfessionalsStore.healthcareProfessionalsData

    // Ensure UI updates are reflected with the autofill values
    await nextTick()
    isFacilitySectionInitialized.value = true
    loadingStore.setIsLoading(false)

    // Ensure UI updates are reflected
    await nextTick()
})
</script>
