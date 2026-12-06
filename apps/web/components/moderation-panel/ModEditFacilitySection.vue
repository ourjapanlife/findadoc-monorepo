<template>
    <Loader v-if="moderationScreenStore.editFacilityScreenIsActive()" />
    <div
        v-if="isFacilitySectionInitialized"
        class="mod-sheet"
        :data-mod-mode="isEditing ? 'edit' : 'preview'"
    >
        <div class="flex items-center justify-between gap-3">
            <ModFormKind
                kind="facility"
                :label="t('modFacilitySection.facilityHeading')"
            />
            <ModFormModeToggle v-if="ownsFormMode" />
        </div>
        <ModAccordion
            tone="facility"
            class="mod-facility-section"
            :title="t('modFacilitySection.contactInformation')"
        >
            <div class="mod-form-grid">
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.nameEn"
                    data-testid="mod-facility-section-nameEn"
                    :label="t('modFacilitySection.labelFacilityNameEn')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityNameEn')"
                    :required="true"
                    :input-validation-check="validateNameEn"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityNameEn')"
                />
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.nameJa"
                    data-testid="mod-facility-section-nameJa"
                    :label="t('modFacilitySection.labelFacilityNameJa')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityNameJa')"
                    :required="true"
                    :input-validation-check="validateNameJa"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityNameJa')"
                />
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.phone"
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
                    v-model="facilityStore.facilitySectionFields.email"
                    data-testid="mod-facility-section-email"
                    :label="t('modFacilitySection.labelFacilityEmail')"
                    type="email"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityEmail')"
                    :required="false"
                    :input-validation-check="validateEmail"
                    :invalid-input-error-message="t(formErrorKey.invalidEmail)"
                />
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.website"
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
                v-model="facilityStore.facilitySectionFields.online"
                data-testid="mod-facility-section-online"
                class="mt-1"
                type="checkbox"
                :disabled="!isEditing"
            >
            <span>
                <span class="font-medium">{{ t('modFacilitySection.onlineLabel') }}</span>
                <span class="mt-1 block text-primary-text-muted">{{ t('modFacilitySection.onlineHint') }}</span>
            </span>
        </label>
        <ModJapaneseInsuranceField
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            v-model:choice="facilityStore.facilitySectionFields.japaneseInsurance"
            v-model:source="facilityStore.facilitySectionFields.japaneseInsuranceSource"
        />
        <ModPaymentOptionsField
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            v-model="facilityStore.facilitySectionFields.paymentOptions"
        />
        <ModOpeningHoursField
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            v-model="facilityStore.facilitySectionFields.openingHours"
        />
        <ModAdditionalInfoField
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            v-model:english="facilityStore.facilitySectionFields.additionalInfoEn"
            v-model:japanese="facilityStore.facilitySectionFields.additionalInfoJa"
        />
        <ModSupportedLanguagesField
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            v-model="facilityStore.facilitySectionFields.supportedLanguages"
        />
        <ModFacilityVerificationField
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            v-model="facilityStore.facilitySectionFields.verificationStatus"
            :has-city="Boolean(facilityStore.facilitySectionFields.cityId.trim())"
        />
        <ModAccordion
            v-if="!facilityStore.facilitySectionFields.online"
            tone="facility"
            class="mod-facility-address-section"
            :title="t('modFacilitySection.addresses')"
        >
            <ModInputField
                v-model="facilityStore.facilitySectionFields.postalCode"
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
                :class="prefectureNamesMatch ? 'invisible' : ''"
                :role="prefectureNamesMatch ? undefined : 'alert'"
            >
                {{ t('modFacilitySection.inputErrorMessagePrefectureMismatch') }}
            </p>
            <div class="mod-form-grid">
                <div class="min-w-0">
                    <label
                        for="mod-edit-facility-section-prefecture-select-en"
                        class="field-label"
                    >
                        {{ t('modFacilitySection.labelFacilityPrefectureEn') }}
                    </label>
                    <select
                        id="mod-edit-facility-section-prefecture-select-en"
                        v-model="facilityStore.facilitySectionFields.prefectureEn"
                        data-testid="mod-facility-section-prefectureEn"
                        name="prefecture-japan-en"
                        class="field"
                        :disabled="!isEditing"
                        @change="onEditPrefectureEn"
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
                        for="mod-edit-facility-section-prefecture-select-ja"
                        class="field-label"
                    >
                        {{ t('modFacilitySection.labelFacilityPrefectureJa') }}
                    </label>
                    <select
                        id="mod-edit-facility-section-prefecture-select-ja"
                        v-model="facilityStore.facilitySectionFields.prefectureJa"
                        data-testid="mod-facility-section-prefectureJa"
                        name="prefecture-japan-ja"
                        class="field"
                        :disabled="!isEditing"
                        @change="onEditPrefectureJa"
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
            <div class="mod-span-2 mt-4">
                <ModCitySuggest
                    id="mod-edit-facility-city-suggest"
                    test-id="mod-facility-city-suggest"
                    @select="applySuggestedEditCity"
                />
            </div>
            <div class="mod-form-grid mt-4 items-end">
                <div class="min-w-0">
                    <ModCityPicker
                        id="mod-edit-facility-section-city"
                        :label="t('modFacilitySection.labelFacilityCityEn')"
                        :prefecture-en="facilityStore.facilitySectionFields.prefectureEn"
                        :city-id="facilityStore.facilitySectionFields.cityId"
                        test-id="mod-facility-section-cityEn"
                        @select="applyEditCity"
                    />
                    <p
                        v-if="!facilityStore.facilitySectionFields.cityId && facilityStore.facilitySectionFields.cityEn"
                        class="mt-1.5 font-sans text-xs text-primary-text-muted"
                    >
                        {{ facilityStore.facilitySectionFields.cityEn }} / {{ facilityStore.facilitySectionFields.cityJa }}
                    </p>
                </div>
                <div
                    v-if="facilityStore.facilitySectionFields.cityJa"
                    class="min-w-0"
                >
                    <span class="field-label">
                        {{ t('modFacilitySection.labelFacilityCityJa') }}
                    </span>
                    <p
                        data-testid="mod-facility-section-cityJa"
                        class="chip"
                    >
                        {{ facilityStore.facilitySectionFields.cityJa }}
                    </p>
                </div>
            </div>
            <div class="mod-form-grid mt-6">
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.addressLine1En"
                    data-testid="mod-facility-section-addressLine1En"
                    :label="t('modFacilitySection.labelFacilityAddressLine1En')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine1En')"
                    :required="true"
                    :input-validation-check="validateAddressLineEn"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityAddressLine1En')"
                />
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.addressLine1Ja"
                    data-testid="mod-facility-section-addressLine1Ja"
                    :label="t('modFacilitySection.labelFacilityAddressLine1Ja')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine1Ja')"
                    :required="true"
                    :input-validation-check="validateAddressLineJa"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityAddressLine1Ja')"
                />
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.addressLine2En"
                    data-testid="mod-facility-section-addressLine2En"
                    :label="t('modFacilitySection.labelFacilityAddressLine2En')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine2En')"
                    :required="false"
                />
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.addressLine2Ja"
                    data-testid="mod-facility-section-addressLine2Ja"
                    :label="t('modFacilitySection.labelFacilityAddressLine2Ja')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityAddressLine2Ja')"
                    :required="false"
                />
            </div>
        </ModAccordion>
        <ModAccordion
            v-if="!facilityStore.facilitySectionFields.online"
            tone="facility"
            class="google-maps-section"
            :title="t('modFacilitySection.googleMapsInformation')"
        >
            <div class="mod-form-grid">
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.googlemapsURL"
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
                    :url="facilityStore.facilitySectionFields.googlemapsURL"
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
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.mapLatitude"
                    data-testid="mod-facility-section-mapLatitude"
                    :label="t('modFacilitySection.labelFacilityMapLatitude')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityMapLatitude')"
                    :required="true"
                    :input-validation-check="validateFloat"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityMapLatitude')"
                />
                <ModInputField
                    v-model="facilityStore.facilitySectionFields.mapLongitude"
                    data-testid="mod-facility-section-mapLongitude"
                    :label="t('modFacilitySection.labelFacilityMapLongitude')"
                    type="text"
                    :placeholder="t('modFacilitySection.placeholderTextFacilityMapLongitude')"
                    :required="true"
                    :input-validation-check="validateFloat"
                    :invalid-input-error-message="t('modFacilitySection.inputErrorMessageFacilityMapLongitude')"
                />
            </div>
            <ModFacilityPlaceConfirm v-if="moderationScreenStore.editFacilityScreenIsActive()" />
        </ModAccordion>
        <ModAccordion
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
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
                    :show-trash-can="false"
                />
            </div>
        </ModAccordion>
        <ModAccordion
            v-if="moderationScreenStore.editFacilityScreenIsActive()"
            tone="facility"
            :title="t('modFacilitySection.existingHPHeading')"
        >
            <div
                v-for="(healthcareProfessional, index) in healthcareProfessionalRelatedToFacilityFiltered"
                :key="`${healthcareProfessional.id}-${index}`"
            >
                <ModDashboardHealthProfessionalCard
                    :healthcare-professional="healthcareProfessional"
                    :healthcare-professionals-related-to-facility="healthcareProfessionalsRelatedToFacility"
                />
            </div>
        </ModAccordion>
    </div>
</template>

<script lang="ts" setup>
import { type Ref, ref, computed, onUnmounted, nextTick, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useAppToast } from '~/composables/useAppToast'
import { useRoute } from 'vue-router'
import { useModerationScreenStore } from '~/stores/moderationScreenStore'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { useI18n } from '#imports'
import { validateAddressLineEn,
    validateAddressLineJa,
    validateNameEn,
    validateNameJa,
    normalizePhoneInput,
    validatePhoneNumber,
    validateEmail,
    validateFloat,
    validatePostalCode,
    validateWebsite } from '~/utils/formValidations'
import { RelationshipAction, type HealthcareProfessional } from '@findadoc/graphql'
import type { CityOption } from '~/utils/cityOptions'
import { pairedPrefectureEn, pairedPrefectureJa } from '~/stores/locationsStore'
import { listPrefectureJapanEn, listPrefectureJapanJa } from '~/utils/prefectureNames'
import { checkPrefectureNameMatch } from '~/utils/facilitiesUtils'
import { stableStringify } from '~/utils/stableStringify'
import { useDirectoryPickerSearch } from '~/composables/useDirectoryPickerSearch'
import { fetchHealthcareProfessionalsWithCount } from '~/utils/graphqlHelpers'
import { formatFirstLocalizedFullName } from '~/utils/nameUtils'
import { useModerationSubmissionUnsavedStore } from '~/stores/moderationSubmissionUnsavedStore'
import { provideModerationFormEditing, useModerationFormEditing } from '~/composables/useModerationFormMode'
import type { FacilityMapsFillTarget } from '~/utils/mapsAutofill'
import { formErrorKey } from '~/utils/formErrorMessage'
import { useExistingFacilityMatch } from '~/composables/useExistingFacilityMatch'
import type { ExistingFacilityMatch } from '~/utils/existingFacility'

const props = defineProps<{
    /** Set by the submission form, which owns the lookup. Undefined means this section looks it up. */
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
const ownsFormMode = moderationScreenStore.editFacilityScreenIsActive()
  && !moderationScreenStore.editSubmissionScreenIsActive()
const ownedEditing = ownsFormMode ? provideModerationFormEditing(false) : null
const parentEditing = useModerationFormEditing()
const isEditing = computed(() => ownedEditing?.value ?? parentEditing.value)
const prefectureNamesMatch = computed(() => checkPrefectureNameMatch({
    prefectureEn: facilityStore.facilitySectionFields.prefectureEn,
    prefectureJa: facilityStore.facilitySectionFields.prefectureJa
}))
const facilityMatchUrl = computed(() => (
    moderationScreenStore.editSubmissionScreenIsActive()
        ? ''
        : facilitySectionFields.value.googlemapsURL))
const { match: matchedFacility } = useExistingFacilityMatch(
    facilityMatchUrl,
    () => facilityStore.selectedFacilityId
)
// The submission form looks the link up itself and passes the match in, with a way to use it.
const shownFacilityMatch = computed(() => (props.existingFacility === undefined
    ? matchedFacility.value
    : props.existingFacility))
const mapsFillCurrent = computed<FacilityMapsFillTarget>(() => ({
    nameEn: facilitySectionFields.value.nameEn,
    nameJa: facilitySectionFields.value.nameJa,
    postalCode: facilitySectionFields.value.postalCode,
    prefectureEn: facilitySectionFields.value.prefectureEn,
    prefectureJa: facilitySectionFields.value.prefectureJa,
    cityId: facilitySectionFields.value.cityId,
    cityEn: facilitySectionFields.value.cityEn,
    cityJa: facilitySectionFields.value.cityJa,
    addressLine1En: facilitySectionFields.value.addressLine1En,
    addressLine1Ja: facilitySectionFields.value.addressLine1Ja,
    mapLatitude: facilitySectionFields.value.mapLatitude,
    mapLongitude: facilitySectionFields.value.mapLongitude
}))

function applyMapsFill(patch: Partial<FacilityMapsFillTarget>) {
    Object.assign(facilitySectionFields.value, patch)
}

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

const healthcareProfessionalsRelatedToFacility = computed(() => facilitySectionFields.value.healthcareProfessionalIds)
// The picker cache holds only the first page, so linked professionals are loaded by id
const linkedHealthcareProfessionals: Ref<HealthcareProfessional[]> = ref([])
let linkedHealthcareProfessionalsRequest = 0
const healthcareProfessionalRelatedToFacilityFiltered = computed<HealthcareProfessional[]>(() =>
    healthcareProfessionalsRelatedToFacility.value.flatMap(
        healthcareProfessionalId =>
            linkedHealthcareProfessionals.value.find(
                healthcareProfessional => healthcareProfessional.id === healthcareProfessionalId
            ) || []
    ))

async function loadLinkedHealthcareProfessionals(ids: string[]) {
    const request = ++linkedHealthcareProfessionalsRequest
    if (!ids.length) {
        linkedHealthcareProfessionals.value = []
        return
    }

    try {
        const { filteredSearchResults } = await fetchHealthcareProfessionalsWithCount({
            ids,
            offset: 0,
            limit: ids.length
        })
        if (request === linkedHealthcareProfessionalsRequest) {
            linkedHealthcareProfessionals.value = filteredSearchResults
        }
    } catch (error) {
        console.error(error)
    }
}

watch(
    () => facilityStore.facilitySectionFields.healthcareProfessionalIds,
    ids => loadLinkedHealthcareProfessionals(ids),
    { immediate: true }
)
// This keeps track of the existing healthcare professionals we are adding to an existing facility
const selectedHealthcareProfessionals: Ref<HealthcareProfessional[]> = ref([])
const selectedHealthcareProfessionalsModel = computed({
    get: () => selectedHealthcareProfessionals.value,
    set: (newValue: HealthcareProfessional[]) => {
        selectedHealthcareProfessionals.value = newValue
        const fields = facilityStore.facilitySectionFields
        const removals = fields.healthProfessionalsRelations
            .filter(relation => relation.action === RelationshipAction.Delete)
        const additions = newValue
            .filter(healthcareProfessional => !fields.healthcareProfessionalIds.includes(healthcareProfessional.id))
            .map(healthcareProfessional => ({
                action: RelationshipAction.Create,
                otherEntityId: healthcareProfessional.id
            }))
        fields.healthProfessionalsRelations = [...removals, ...additions]
    }
})

watch(
    () => facilityStore.facilitySectionFields.healthcareProfessionalIds,
    linkedIds => {
        selectedHealthcareProfessionals.value = selectedHealthcareProfessionals.value
            .filter(healthcareProfessional => !linkedIds.includes(healthcareProfessional.id))
    }
)
const defaultHealthcareProfessionalSuggestions: Ref<HealthcareProfessional[]> = ref([])

const handleHealthcareProfessionalsInputChange = useDirectoryPickerSearch(
    query => healthcareProfessionalsStore.searchHealthcareProfessionals(query),
    rows => rows.filter(healthcareProfessional =>
        !facilityStore.facilitySectionFields.healthcareProfessionalIds.includes(healthcareProfessional.id))
)

const healthcareProfessionalsToDisplayCallback = (healthcareProfessional: HealthcareProfessional) =>
    [formatFirstLocalizedFullName(healthcareProfessional.names)]

function onEditPrefectureEn() {
    const fields = facilityStore.facilitySectionFields
    const prefectureJa = pairedPrefectureJa(fields.prefectureEn)
    if (prefectureJa) fields.prefectureJa = prefectureJa
    clearEditCity()
}

function onEditPrefectureJa() {
    const fields = facilityStore.facilitySectionFields
    const prefectureEn = pairedPrefectureEn(fields.prefectureJa)
    if (prefectureEn) fields.prefectureEn = prefectureEn
    clearEditCity()
}

function clearEditCity() {
    if (!isFacilitySectionInitialized.value) return

    facilityStore.facilitySectionFields.cityId = ''
    facilityStore.facilitySectionFields.cityEn = ''
    facilityStore.facilitySectionFields.cityJa = ''
}

function applySuggestedEditCity(city: (CityOption & { prefectureJa: string }) | null) {
    if (!city) {
        const fields = facilityStore.facilitySectionFields
        fields.cityId = ''
        fields.cityEn = ''
        fields.cityJa = ''
        return
    }

    const fields = facilityStore.facilitySectionFields
    fields.prefectureEn = city.prefectureEn
    fields.prefectureJa = city.prefectureJa
    applyEditCity(city)
}

function applyEditCity(city: CityOption | null) {
    const fields = facilityStore.facilitySectionFields
    if (!city) {
        const saved = facilityStore.selectedFacilityData?.contact?.address
        const samePrefecture = fields.prefectureEn.trim().toLowerCase()
          === (saved?.prefectureEn ?? '').trim().toLowerCase()
          && fields.prefectureJa.trim() === (saved?.prefectureJa ?? '').trim()
        fields.cityId = ''
        fields.cityEn = samePrefecture ? (saved?.cityEn ?? '') : ''
        fields.cityJa = samePrefecture ? (saved?.cityJa ?? '') : ''
        return
    }

    fields.cityId = city.id
    fields.cityEn = city.nameEn
    fields.cityJa = city.nameJa
}

const routeFacilityId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''))
// Only the latest load may fill the form, so a slow answer for an older id is dropped.
let facilitySectionLoads = 0

/** Fills the form from the facility in the URL. A reload fetches it by id instead of starting empty. */
async function initializeFacilitySection(id: string) {
    const load = ++facilitySectionLoads
    isFacilitySectionInitialized.value = false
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
        toast.error(t('modFacilitySection.errorMessageFacilityId'))
        return
    }

    // A pending add or remove belongs to the facility it was made on, not the one opened next.
    // Cleared here, not in initializeFacilitySectionValues: a save calls that and must keep edits made meanwhile.
    facilityStore.facilitySectionFields.healthProfessionalsRelations = []
    selectedHealthcareProfessionals.value = []
    facilityStore.initializeFacilitySectionValues(facility)
    defaultHealthcareProfessionalSuggestions.value = healthcareProfessionalsStore.healthcareProfessionalsData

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
