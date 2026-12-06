<template>
    <div class="mod-form-grid">
        <div
            v-for="select in selects"
            :key="select.key"
            class="min-w-0"
        >
            <label
                :for="select.field.id"
                class="field-label"
            >
                {{ select.label }}
            </label>
            <select
                :id="select.field.id"
                v-model="select.model.value"
                :data-testid="select.testId"
                :name="select.name"
                class="field"
                required
                :disabled="!isEditing"
                v-bind="select.field.controlAttributes.value"
                @change="onChange(select.key)"
                @blur="select.field.touch"
            >
                <option
                    v-for="(prefecture, index) in select.options"
                    :key="index"
                >
                    {{ prefecture }}
                </option>
            </select>
            <ModFieldError
                :id="select.field.errorId"
                :message="select.field.visibleError.value"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import { useModerationFormField } from '~/composables/useModerationFormValidation'
import { listPrefectureJapanEn, listPrefectureJapanJa } from '~/utils/prefectureNames'
import { checkPrefectureNameMatch } from '~/utils/facilitiesUtils'
import ModFieldError from '~/components/moderation-panel/ModFieldError.vue'

/** The English and Japanese prefecture selects. Both are required, and the English one reports a mismatched pair. */
const props = defineProps<{ idPrefix: string }>()
const prefectureEn = defineModel<string>('en', { required: true })
const prefectureJa = defineModel<string>('ja', { required: true })
const emit = defineEmits<{ change: [language: 'en' | 'ja'] }>()

const { t } = useI18n()
const isEditing = useModerationFormEditing()

const namesMatch = computed(() => checkPrefectureNameMatch({
    prefectureEn: prefectureEn.value,
    prefectureJa: prefectureJa.value
}))

const englishField = useModerationFormField({
    id: `${props.idPrefix}-prefecture-select-en`,
    label: () => t('modFacilitySection.labelFacilityPrefectureEn'),
    required: true,
    error: () => {
        if (!prefectureEn.value.trim()) {
            return t('modInputField.chooseOne')
        }
        return namesMatch.value ? undefined : t('modFacilitySection.inputErrorMessagePrefectureMismatch')
    }
})
const japaneseField = useModerationFormField({
    id: `${props.idPrefix}-prefecture-select-ja`,
    label: () => t('modFacilitySection.labelFacilityPrefectureJa'),
    required: true,
    error: () => prefectureJa.value.trim() ? undefined : t('modInputField.chooseOne')
})

const selects = computed(() => [
    {
        key: 'en' as const,
        field: englishField,
        model: prefectureEn,
        label: t('modFacilitySection.labelFacilityPrefectureEn'),
        testId: 'mod-facility-section-prefectureEn',
        name: 'prefecture-japan-en',
        options: listPrefectureJapanEn
    },
    {
        key: 'ja' as const,
        field: japaneseField,
        model: prefectureJa,
        label: t('modFacilitySection.labelFacilityPrefectureJa'),
        testId: 'mod-facility-section-prefectureJa',
        name: 'prefecture-japan-ja',
        options: listPrefectureJapanJa
    }
])

function onChange(language: 'en' | 'ja') {
    // A pick is a finished answer, so the field shows its error now instead of waiting for blur.
    if (language === 'en') {
        englishField.touch()
    } else {
        japaneseField.touch()
    }
    emit('change', language)
}
</script>
