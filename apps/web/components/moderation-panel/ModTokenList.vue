<template>
    <ul
        v-if="labels.length"
        ref="list"
        class="mod-token-list m-0 mt-2 flex list-none flex-wrap gap-2 p-0"
    >
        <li
            v-for="(label, index) in labels"
            :key="`${index}-${label}`"
            class="chip max-w-full min-w-0 gap-1"
            :class="removable && isEditing ? 'pr-1' : ''"
            data-testid="mod-token"
        >
            <ChipTag
                :label="label"
                bare
            />
            <button
                v-if="removable && isEditing"
                type="button"
                class="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-base leading-none
                    text-primary-text-muted transition-colors hover:bg-accent-bg hover:text-primary-text
                    focus-visible:outline-2 focus-visible:outline-primary"
                :aria-label="t('modTokenList.remove', { name: label })"
                data-testid="mod-token-remove"
                @click="remove(index)"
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
import { nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'

/*
 * The chosen values of a moderation picker. An empty list says "None selected" instead of
 * leaving a blank gap, and in edit mode each chip has its own × inside it, so a value can be
 * removed without reopening the search. The parent removes the value at the emitted index.
 */
const props = defineProps<{
    labels: string[]
    removable?: boolean
    /** The picker's input, which takes focus when the last chip is removed. */
    inputId?: string
}>()

const emit = defineEmits<{
    remove: [index: number]
}>()

const { t } = useI18n()
const isEditing = useModerationFormEditing()
const list = ref<HTMLUListElement>()

/** Removes one chip and keeps focus in the picker: the next ×, else the previous one, else the input. */
async function remove(index: number) {
    emit('remove', index)
    await nextTick()
    const buttons = [...list.value?.querySelectorAll<HTMLButtonElement>('[data-testid="mod-token-remove"]') ?? []]
    const input = props.inputId ? document.getElementById(props.inputId) : null
    const target = buttons[index] ?? buttons[index - 1] ?? input
    target?.focus()
}
</script>
