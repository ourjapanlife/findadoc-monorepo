<template>
    <fieldset
        class="mb-3 flex flex-col gap-3"
        data-testid="mod-facility-section-verification"
    >
        <legend class="mb-2 text-sm font-medium text-primary-text">
            {{ t('modFacilitySection.verificationLabel') }}
        </legend>
        <p
            class="m-0 text-sm text-primary-text-muted"
            data-testid="mod-facility-section-verification-hint"
        >
            {{ online ? t('modFacilitySection.verificationOnlineHint') : t('modFacilitySection.verificationHint') }}
        </p>
        <label
            v-for="option in options"
            :key="option.value"
            class="flex items-start gap-2 text-sm text-primary-text"
        >
            <input
                v-model="choice"
                :data-testid="option.testId"
                class="mt-1"
                type="radio"
                :name="radioName"
                :value="option.value"
                :disabled="!isEditing || option.disabled"
            >
            <span>{{ option.label }}</span>
        </label>
        <p
            v-if="!canConfirm && online"
            class="m-0 text-sm text-primary-text-muted"
            data-testid="mod-facility-section-verification-needs-website"
        >
            {{ t('modFacilitySection.verificationNeedsWebsite') }}
        </p>
        <p
            v-else-if="!canConfirm"
            class="m-0 text-sm text-primary-text-muted"
            data-testid="mod-facility-section-verification-needs-city"
        >
            {{ t('modFacilitySection.verificationNeedsCity') }}
        </p>
    </fieldset>
</template>

<script setup lang="ts">
import { computed, useId, watch } from 'vue'
import { useI18n } from '#imports'
import { FacilityVerificationStatus } from '@findadoc/graphql'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import type { FacilityVerificationChoice } from '~/utils/facilityVerification'

/**
 * Unverified or confirmed. A confirmed clinic shows the small "See an error?" link instead of the
 * "Help us confirm this listing" card (docs/facility-corrections.md). The API confirms an
 * in-person facility only with a city, and an online one only with its https website, so
 * confirmed is unavailable until the form has it (`canConfirmFacility`).
 */
const props = defineProps<{ canConfirm: boolean, online: boolean }>()

const { t } = useI18n()
const isEditing = useModerationFormEditing()
const radioName = `facility-verification-${useId()}`

const choice = defineModel<FacilityVerificationChoice>({ required: true })

// Clearing what confirmed needs takes the confirmation with it, as the API would. A moderator
// who switches between in person and online confirms again: the two check different things.
// Loading saved data happens in preview, so only an edit resets the choice.
watch(() => props.canConfirm, canConfirm => {
    if (!canConfirm) {
        choice.value = FacilityVerificationStatus.Unverified
    }
})
watch(() => props.online, () => {
    if (isEditing.value) {
        choice.value = FacilityVerificationStatus.Unverified
    }
})

const options = computed(() => [
    {
        value: FacilityVerificationStatus.Unverified,
        label: t('modFacilitySection.verificationUnverified'),
        testId: 'mod-facility-section-verification-unverified',
        disabled: false
    },
    {
        value: FacilityVerificationStatus.Confirmed,
        label: t('modFacilitySection.verificationConfirmed'),
        testId: 'mod-facility-section-verification-confirmed',
        disabled: !props.canConfirm
    }
])
</script>
