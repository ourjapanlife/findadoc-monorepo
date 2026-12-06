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
                {{ license }}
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
        <ModTokenList :labels="additionalCredentials" />
        <p
            v-if="hiddenDegrees.length"
            class="mt-2 text-sm text-primary-text-muted"
        >
            {{ t('modHealthcareProfessionalSection.storedHiddenDegrees', { degrees: hiddenDegrees.join(', ') }) }}
        </p>
        <p class="mt-2 text-sm text-primary-text-muted">
            {{ t('modHealthcareProfessionalSection.listingShowsSavedDegrees') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, type Ref } from 'vue'
import type { Degree, Maybe } from '@findadoc/graphql'
import { filterByCaseInsensitiveIncludes } from '~/utils/moderationSearchUtils'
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
// A professional needs a clinical license, which is what puts the first degree in the list.
const licenseField = useModerationFormField({
    id: 'primary-license',
    label: () => t('modHealthcareProfessionalSection.selectPrimaryLicense'),
    required: true,
    error: () => (props.degrees?.length ?? 0) > 0 ? undefined : t('modInputField.chooseOne')
})

const primaryLicense = ref<Degree | ''>('')
const primaryPicked = ref(false)
const additionalCredentials = ref<Degree[]>([])
const preservedClinicalLicenses = ref<Degree[]>([])
const hiddenDegrees = ref<Degree[]>([])
const recommendation = ref<LicenseRecommendation | null>(null)

const primaryLicenseLabels = computed<string[]>(() => {
    if (primaryLicense.value) {
        return [primaryLicense.value]
    }
    return [...preservedClinicalLicenses.value]
})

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

function onCredentialSearch(filteredItems: Ref<Degree[]>, inputValue: string) {
    filteredItems.value = filterByCaseInsensitiveIncludes([...PICKER_CREDENTIALS], inputValue)
}

function credentialLabel(credential: Degree) {
    return [credential]
}
</script>
