<template>
    <div class="mb-4 flex flex-col gap-3">
        <p
            class="text-sm text-primary-text-muted"
            data-testid="mod-form-required-legend"
        >
            {{ t('modForm.requiredLegend') }}
        </p>
        <div
            role="alert"
            data-testid="mod-form-error-summary"
        >
            <div
                v-if="form.attempted.value && form.invalidFields.value.length"
                class="rounded-xl border border-error bg-error/10 p-4 text-primary-text"
            >
                <p class="font-semibold">
                    {{ t('modForm.errorSummaryHeading') }}
                </p>
                <ul class="mt-2 list-disc pl-5">
                    <li
                        v-for="field in form.invalidFields.value"
                        :key="field.id"
                    >
                        <a
                            :href="`#${field.id}`"
                            class="underline underline-offset-2"
                            data-testid="mod-form-error-summary-link"
                            @click.prevent="focusModerationField(field.id)"
                        >
                            {{ field.label }}</a>: {{ field.message }}
                    </li>
                </ul>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import { focusModerationField, useModerationFormValidation } from '~/composables/useModerationFormValidation'

/** The required-fields legend, and after a failed submit one list of every field to fix. */
const { t } = useI18n()
const form = useModerationFormValidation()
</script>
