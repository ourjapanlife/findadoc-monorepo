<template>
    <div class="flex flex-col">
        <label
            :for="field.id"
            class="field-label"
        >
            {{ label }}
            <span
                v-if="!required"
                class="ml-1 font-normal text-primary-text-muted"
            >
                ({{ t('modInputField.optional') }})
            </span>
        </label>
        <input
            :id="field.id"
            v-model="model"
            :type="type"
            :inputmode="inputmode"
            :placeholder="placeholder"
            :required="required"
            :readonly="!isEditing"
            :tabindex="isEditing ? undefined : -1"
            v-bind="field.controlAttributes.value"
            class="field mod-input-field"
            @blur="onBlur"
        >
        <slot
            v-if="checksValue"
            name="error"
            :error-id="field.errorId"
            :message="field.visibleError.value"
        >
            <ModFieldError
                :id="field.errorId"
                :message="field.visibleError.value"
            />
        </slot>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, type PropType } from 'vue'
import { useI18n } from '#imports'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import { useModerationFormField, type ModerationFieldValidateOn } from '~/composables/useModerationFormValidation'
import ModFieldError from '~/components/moderation-panel/ModFieldError.vue'

const { t } = useI18n()
const isEditing = useModerationFormEditing()

const model = defineModel<string>()

const props = defineProps({
    label: {
        type: String,
        required: true
    },
    type: String,
    inputmode: String as PropType<'text' | 'tel' | 'email' | 'url' | 'numeric' | 'decimal' | 'search' | 'none'>,
    placeholder: String,
    required: Boolean,
    invalidInputErrorMessage: String,
    inputValidationCheck: Function as PropType<(value: string) => boolean>,
    /** 'input' (default) re-checks as the value changes once touched; 'blur' waits for the field to lose focus. */
    validateOn: String as PropType<ModerationFieldValidateOn>,
    /** The name in the error summary when the label alone is ambiguous, such as two "Last name" fields. */
    summaryLabel: String,
    /** Rewrites the value on blur, such as a phone into the form the API stores. */
    normalizeOnBlur: Function as PropType<(value: string) => string>
})

/** Empty and required, or filled and failing its check. An empty optional field is valid. */
function fieldError(): string | undefined {
    const value = model.value ?? ''
    const message = props.invalidInputErrorMessage ?? t('modInputField.invalid')
    if (value.trim() === '') {
        return props.required ? t('modInputField.required') : undefined
    }
    if (props.inputValidationCheck && !props.inputValidationCheck(value)) {
        return message
    }
    return undefined
}

// Only a field that can be wrong keeps room for its error line.
const checksValue = computed(() =>
    props.required || props.inputValidationCheck !== undefined || props.invalidInputErrorMessage !== undefined)

const field = useModerationFormField({
    label: () => props.summaryLabel ?? props.label,
    required: () => props.required,
    validateOn: () => props.validateOn,
    error: fieldError
})

async function onBlur() {
    if (props.normalizeOnBlur && isEditing.value && typeof model.value === 'string') {
        model.value = props.normalizeOnBlur(model.value)
        // The parent passes the normalized value back on the next render; check that one.
        await nextTick()
    }
    field.touch()
}
</script>
