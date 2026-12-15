<template>
    <div
        ref="root"
        class="mb-4 flex flex-col gap-3"
    >
        <p
            class="text-sm text-primary-text-muted"
            data-testid="mod-form-required-legend"
        >
            {{ t('modForm.requiredLegend') }}
        </p>
        <!-- Announced once per failed submit. The list below is not live, so typing a fix does not re-announce it. -->
        <p
            role="alert"
            class="sr-only"
            data-testid="mod-form-error-announcement"
        >
            <span
                v-if="showsSummary"
                :key="form.attempts.value"
            >{{ t('modForm.errorSummaryHeading') }}</span>
        </p>
        <div data-testid="mod-form-error-summary">
            <div
                v-if="showsSummary"
                :id="MODERATION_FORM_SUMMARY_ID"
                tabindex="-1"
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
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from '#imports'
import {
    focusModerationField,
    MODERATION_FORM_SUMMARY_ID,
    useModerationFormValidation
} from '~/composables/useModerationFormValidation'

/** The required-fields legend, and after a failed submit one list of every field to fix. */
const { t } = useI18n()
const form = useModerationFormValidation()
const root = ref<HTMLElement>()
const showsSummary = computed(() => form.attempted.value && form.invalidFields.value.length > 0)

// v-show and preview mode hide sections without touching the fields' values, so watch the form itself.
let observer: MutationObserver | null = null
onMounted(() => {
    const formElement = root.value?.parentElement
    if (!formElement) {
        return
    }
    observer = new MutationObserver(records => {
        // The summary's own list changing is not a layout change of the form.
        const outsideSummary = records.some(record => !root.value?.contains(record.target))
        if (form.attempted.value && outsideSummary) {
            form.refreshLayout()
        }
    })
    observer.observe(formElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden', 'open', 'data-mod-mode']
    })
})
onBeforeUnmount(() => {
    observer?.disconnect()
})
</script>
