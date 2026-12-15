<template>
    <div class="flex min-w-0 flex-col">
        <label
            :for="field.id"
            class="field-label"
        >
            {{ t('modFacilitySection.labelFacilityPrefecture') }}
        </label>
        <select
            :id="field.id"
            :value="selectedValue"
            data-testid="mod-facility-section-prefecture"
            name="prefecture"
            class="field"
            required
            :disabled="!isEditing"
            v-bind="field.controlAttributes.value"
            @change="onChange"
            @blur="field.touch"
        >
            <option value="">
                {{ t('modFacilitySection.placeholderSelectPrefecture') }}
            </option>
            <option
                v-for="option in PREFECTURE_OPTIONS"
                :key="option.value"
                :value="option.value"
            >
                {{ option.label }}
            </option>
        </select>
        <ModFieldError
            :id="field.errorId"
            :message="field.visibleError.value"
        />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import { useModerationFormField } from '~/composables/useModerationFormValidation'
import { checkPrefectureNameMatch } from '~/utils/facilitiesUtils'
import { PREFECTURE_OPTIONS, prefectureOptionValue, prefecturePair } from '~/utils/facilityFormLocation'
import ModFieldError from '~/components/moderation-panel/ModFieldError.vue'

/** One prefecture select. A pick sets the English and the Japanese name together. */
const props = defineProps<{
    id: string
    prefectureEn: string
    prefectureJa: string
}>()
const emit = defineEmits<{ change: [prefecture: { prefectureEn: string, prefectureJa: string }] }>()

const { t } = useI18n()
const isEditing = useModerationFormEditing()
// A saved pair that disagrees selects nothing, so picking the shown prefecture still counts as a change.
const pairMatches = computed(() => checkPrefectureNameMatch({
    prefectureEn: props.prefectureEn,
    prefectureJa: props.prefectureJa
}))
const selectedValue = computed(() => pairMatches.value ? prefectureOptionValue(props.prefectureEn) : '')

const field = useModerationFormField({
    id: props.id,
    label: () => t('modFacilitySection.labelFacilityPrefecture'),
    required: true,
    error: () => {
        if (!props.prefectureEn.trim()) {
            return t('modInputField.chooseOne')
        }
        // A saved pair from before this select can disagree. Picking again fixes it.
        return pairMatches.value ? undefined : t('modFacilitySection.inputErrorMessagePrefectureMismatch')
    }
})

function onChange(event: Event) {
    if (!(event.target instanceof HTMLSelectElement)) {
        return
    }
    // A pick is a finished answer, so the field shows its error now instead of waiting for blur.
    field.touch()
    emit('change', prefecturePair(event.target.value))
}
</script>
