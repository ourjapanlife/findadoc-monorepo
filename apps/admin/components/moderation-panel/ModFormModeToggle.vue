<template>
    <div
        v-if="available"
        class="flex flex-wrap items-center justify-end gap-3"
    >
        <p
            :id="hintId"
            class="text-sm text-primary-text-muted"
            data-testid="mod-form-mode-hint"
        >
            {{ isEditing ? t('modForm.editHint') : t('modForm.previewHint') }}
        </p>
        <div
            role="group"
            :aria-label="t('modForm.modeLabel')"
            :aria-describedby="hintId"
            class="inline-flex shrink-0 rounded-full border border-accent-bg p-0.5"
            data-testid="mod-form-mode-toggle"
        >
            <button
                v-for="mode in modes"
                :key="mode.testId"
                type="button"
                class="min-h-9 rounded-full px-4 text-sm font-semibold"
                :class="isEditing === mode.value
                    ? 'bg-primary text-primary-text-inverted'
                    : 'text-primary-text hover:bg-accent-bg/30'"
                :aria-pressed="isEditing === mode.value"
                :data-testid="mode.testId"
                @click="setMode(mode.value)"
            >
                {{ mode.label }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from '#imports'
import { useModerationFormEditingSource } from '~/composables/useModerationFormMode'

const { t } = useI18n()
const editing = useModerationFormEditingSource()
const hintId = useId()
const available = editing !== null
const isEditing = computed(() => editing?.value ?? true)

function setMode(value: boolean) {
    if (editing) {
        editing.value = value
    }
}

const modes = computed(() => [
    { value: false, label: t('modForm.preview'), testId: 'mod-form-mode-preview' },
    { value: true, label: t('modForm.edit'), testId: 'mod-form-mode-edit' }
])
</script>
