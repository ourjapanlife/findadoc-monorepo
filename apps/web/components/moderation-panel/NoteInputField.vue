<template>
    <div class="flex w-full flex-col">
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
        <textarea
            :id="field.id"
            v-model="model"
            v-auto-grow
            class="field field-textarea"
            :placeholder="placeholder"
            :required="required"
            :readonly="!isEditing"
            :tabindex="isEditing ? undefined : -1"
            v-bind="field.controlAttributes.value"
            @blur="field.touch"
        />
        <ModFieldError
            v-if="required"
            :id="field.errorId"
            :message="field.visibleError.value"
        />
    </div>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'
import { useModerationFormField } from '~/composables/useModerationFormValidation'
import { vAutoGrow } from '~/composables/useAutoGrowTextarea'
import ModFieldError from '~/components/moderation-panel/ModFieldError.vue'

const { t } = useI18n()
const isEditing = useModerationFormEditing()
const model = defineModel<string>()

const props = defineProps<{
    label: string
    placeholder?: string
    required: boolean
}>()

const field = useModerationFormField({
    label: () => props.label,
    required: () => props.required,
    error: () => props.required && (model.value ?? '').trim() === '' ? t('modInputField.required') : undefined
})
</script>
