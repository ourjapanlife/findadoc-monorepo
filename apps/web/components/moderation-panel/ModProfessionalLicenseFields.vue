<template>
    <div class="mod-picker">
        <label
            class="field-label"
            :for="licenseField.id"
        >
            {{ t('modHealthcareProfessionalSection.selectPrimaryLicense') }}
        </label>
        <select
            :id="licenseField.id"
            data-testid="mod-healthcare-professional-primary-license"
            class="field mod-edit-only"
            :disabled="!isEditing"
            required
            v-bind="licenseField.controlAttributes.value"
            :value="primaryLicense"
            @change="onPrimaryChange"
        >
            <option value="">
                {{ t('modHealthcareProfessionalSection.placeholderPrimaryLicense') }}
            </option>
            <option
                v-for="license in PICKER_PRIMARY_LICENSES"
                :key="license"
                :value="license"
            >
                {{ labelOf(license) }}
            </option>
        </select>
        <ModFieldError
            :id="licenseField.errorId"
            :message="licenseField.visibleError.value"
        />
        <ModTokenList
            :labels="primaryLicenseLabels"
            data-testid="mod-primary-license-tokens"
        />
        <p
            v-if="recommendationText"
            class="mt-2 text-sm text-primary-text-muted"
            data-testid="mod-license-recommendation"
        >
            {{ recommendationText }}
        </p>
    </div>
    <div class="mod-picker">
        <label
            class="field-label"
            for="additional-credentials"
        >
            {{ t('modHealthcareProfessionalSection.selectAdditionalCredentials') }}
        </label>
        <ModSearchBar
            v-model="credentialsModel"
            input-id="additional-credentials"
            data-testid="mod-healthcare-professional-additional-credentials"
            :place-holder-text="t('modHealthcareProfessionalSection.placeholderAdditionalCredentials')"
            :no-match-text="t('modHealthcareProfessionalSection.noDegreesWereFound')"
            :fields-to-display-callback="credentialLabel"
            :default-suggestions="[...PICKER_CREDENTIALS]"
            @search-input-change="onCredentialSearch"
        />
        <ModTokenList
            :labels="credentialLabels"
            removable
            input-id="additional-credentials"
            data-testid="mod-additional-credential-tokens"
            @remove="removeCredential"
        />
        <p
            v-if="hiddenDegrees.length"
            class="mt-2 text-sm text-primary-text-muted"
        >
            {{ t('modHealthcareProfessionalSection.storedHiddenDegrees', { degrees: hiddenDegreeLabels }) }}
        </p>
        <p class="mt-2 text-sm text-primary-text-muted">
            {{ t('modHealthcareProfessionalSection.listingShowsSavedDegrees') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, type Ref } from 'vue'
import type { Degree, Maybe } from '@findadoc/graphql'
import { withoutIndex } from '~/utils/moderationSearchUtils'
import { DEGREE_NAME_KEYS, degreeLabel, degreeMatchesQuery } from '~/utils/degreeLabels'
import {
    PICKER_CREDENTIALS,
    PICKER_PRIMARY_LICENSES,
    degreesFromForm,
    formStateFromDegrees,
    type LicenseRecommendation
} from '~/utils/professionalLicense'
import { useI18n } from '#imports'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import { useModerationFormField } from '~/composables/useModerationFormValidation'
import ModFieldError from '~/components/moderation-panel/ModFieldError.vue'

/*
 * Every professional has exactly one primary clinical license. Picking one keeps only that
 * clinical license in the degrees; credentials such as PhD stay. The stored primary is shown even
 * when the saved degrees list more than one clinical license, and those licenses stay saved until
 * the moderator picks a primary: a credential edit alone does not drop one.
 */
const props = defineProps<{
    degrees?: Degree[] | null
    storedPrimaryLicense?: Maybe<Degree>
}>()

const emit = defineEmits<{
    'update:degrees': [degrees: Degree[]]
}>()

const { t } = useI18n()
const isEditing = useModerationFormEditing()

const primaryLicense = ref<Degree | ''>('')
const primaryPicked = ref(false)
const additionalCredentials = ref<Degree[]>([])
const preservedClinicalLicenses = ref<Degree[]>([])
const hiddenDegrees = ref<Degree[]>([])
const recommendation = ref<LicenseRecommendation | null>(null)

const labelOf = (degree: Degree) => degreeLabel(degree, t(DEGREE_NAME_KEYS[degree]))

// Every professional needs a primary clinical license; a credential such as PhD alone is not one.
const licenseField = useModerationFormField({
    id: 'primary-license',
    label: () => t('modHealthcareProfessionalSection.selectPrimaryLicense'),
    required: true,
    error: () => primaryLicense.value ? undefined : t('modInputField.chooseOne')
})

const primaryLicenseLabels = computed<string[]>(() => {
    if (primaryLicense.value) {
        return [labelOf(primaryLicense.value)]
    }
    return preservedClinicalLicenses.value.map(labelOf)
})

const credentialLabels = computed(() => additionalCredentials.value.map(labelOf))
const hiddenDegreeLabels = computed(() => hiddenDegrees.value.map(labelOf).join(', '))

const recommendationText = computed(() => {
    if (!recommendation.value || primaryLicense.value) {
        return ''
    }
    if (recommendation.value === 'MD') {
        return t('modHealthcareProfessionalSection.licenseRecommendationMd')
    }
    if (recommendation.value === 'one_dental_license') {
        return t('modHealthcareProfessionalSection.licenseRecommendationDental')
    }
    return t('modHealthcareProfessionalSection.licenseRecommendationConfirm')
})

function load(degrees: readonly Degree[] | null | undefined, storedPrimary: Maybe<Degree> | undefined) {
    const state = formStateFromDegrees(degrees)
    const keptPrimary = storedPrimary && state.preservedClinicalLicenses.includes(storedPrimary) ? storedPrimary : null
    primaryLicense.value = keptPrimary ?? state.primaryLicense ?? ''
    primaryPicked.value = false
    additionalCredentials.value = [...state.additionalCredentials]
    preservedClinicalLicenses.value = [...state.preservedClinicalLicenses]
    hiddenDegrees.value = [...state.hiddenDegrees]
    recommendation.value = state.recommendation
}

watch(
    () => [props.degrees, props.storedPrimaryLicense] as const,
    () => load(props.degrees, props.storedPrimaryLicense),
    { immediate: true }
)

function publish() {
    emit('update:degrees', degreesFromForm({
        primaryLicense: primaryPicked.value ? primaryLicense.value || null : null,
        additionalCredentials: additionalCredentials.value,
        preservedClinicalLicenses: preservedClinicalLicenses.value,
        hiddenDegrees: hiddenDegrees.value
    }))
}

function onPrimaryChange(event: Event) {
    primaryLicense.value = (event.target as HTMLSelectElement).value as Degree | ''
    primaryPicked.value = true
    publish()
}

const credentialsModel = computed({
    get: () => additionalCredentials.value,
    set: (value: Degree[]) => {
        additionalCredentials.value = value
        publish()
    }
})

function removeCredential(index: number) {
    credentialsModel.value = withoutIndex(additionalCredentials.value, index)
}

/** Typing "MPH" or "public health" both find the Master of Public Health. */
function onCredentialSearch(filteredItems: Ref<Degree[]>, inputValue: string) {
    filteredItems.value = PICKER_CREDENTIALS
        .filter(credential => degreeMatchesQuery(credential, t(DEGREE_NAME_KEYS[credential]), inputValue))
}

function credentialLabel(credential: Degree) {
    return [labelOf(credential)]
}
</script>
