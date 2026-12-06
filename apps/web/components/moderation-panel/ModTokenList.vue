<template>
    <ul
        v-if="labels.length"
        class="mod-token-list m-0 mt-2 flex list-none flex-wrap gap-2 p-0"
    >
        <li
            v-for="(label, index) in labels"
            :key="`${index}-${label}`"
            class="flex max-w-full min-w-0 items-center gap-1"
            data-testid="mod-token"
        >
            <ChipTag :label="label" />
            <button
                v-if="removable && isEditing"
                type="button"
                class="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-lg leading-none
                    text-primary-text hover:bg-accent-bg"
                :aria-label="t('modTokenList.remove', { name: label })"
                data-testid="mod-token-remove"
                @click="emit('remove', index)"
            >
                <span aria-hidden="true">×</span>
            </button>
        </li>
    </ul>
    <p
        v-else
        class="mod-token-list m-0 mt-2 text-sm text-primary-text-muted"
        data-testid="mod-token-list-empty"
    >
        {{ t('modTokenList.noneSelected') }}
    </p>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'

/*
 * The chosen values of a moderation picker. An empty list says "None selected" instead of
 * leaving a blank gap, and in edit mode each chip has its own × so a value can be removed
 * without reopening the search. The parent removes the value at the emitted index.
 */
defineProps<{
    labels: string[]
    removable?: boolean
}>()

const emit = defineEmits<{
    remove: [index: number]
}>()

const { t } = useI18n()
const isEditing = useModerationFormEditing()
</script>
