<template>
    <div
        v-if="open"
        data-testid="mod-delete-dialog"
        class="fixed inset-0 z-50 flex items-center justify-center bg-scrim/50 p-4"
    >
        <div
            ref="panel"
            class="w-full max-w-md rounded-xl border border-error bg-secondary-bg p-6 shadow-sm"
            role="alertdialog"
            aria-modal="true"
            :aria-labelledby="titleId"
            :aria-describedby="messageId"
            :aria-busy="pending"
        >
            <h2
                :id="titleId"
                class="text-lg font-semibold text-error"
            >
                {{ title }}
            </h2>
            <p
                :id="messageId"
                class="mt-2 leading-relaxed whitespace-pre-line text-primary-text"
            >
                {{ message }}
            </p>
            <label
                :for="inputId"
                class="field-label mt-4"
            >
                {{ t('modEditFacilityOrHPTopbar.deleteTypeToConfirm', { word: DELETE_CONFIRMATION_WORD }) }}
            </label>
            <input
                :id="inputId"
                ref="confirmInput"
                v-model="typed"
                type="text"
                class="field"
                autocomplete="off"
                spellcheck="false"
                data-testid="mod-delete-confirmation"
                :disabled="pending"
            >
            <div class="mt-6 flex justify-end gap-3">
                <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    :disabled="pending"
                    data-testid="mod-delete-cancel"
                    @click="emit('cancel')"
                >
                    {{ t('common.cancel') }}
                </button>
                <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    :disabled="pending || !confirmed"
                    data-testid="mod-delete-confirm"
                    @click="emit('confirm')"
                >
                    <ButtonSpinner v-if="pending" />
                    {{ t('modEditFacilityOrHPTopbar.deleteButtonText') }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, toRef, useId, watch } from 'vue'
import { useI18n } from '#imports'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useFocusTrap } from '@findadoc/web-base/composables/useFocusTrap'
import { DELETE_CONFIRMATION_WORD, deleteIsConfirmed } from '~/utils/permanentDelete'

/*
 * Asks an admin to type a word before a record is deleted for good. Delete stays disabled until
 * the word matches, so a stray click or Enter cannot erase anything.
 */
const props = defineProps<{
    open: boolean
    title: string
    message: string
    pending: boolean
}>()

const emit = defineEmits<{
    confirm: []
    cancel: []
}>()

const { t } = useI18n()
const panel = ref<HTMLElement | null>(null)
const confirmInput = ref<HTMLElement | null>(null)
const titleId = useId()
const messageId = useId()
const inputId = useId()
const typed = ref('')

const confirmed = computed(() => deleteIsConfirmed(typed.value))

watch(() => props.open, isOpen => {
    if (isOpen) {
        typed.value = ''
    }
})

useFocusTrap(panel, toRef(props, 'open'), {
    onEscape: () => {
        if (!props.pending) emit('cancel')
    },
    initialFocus: confirmInput
})
</script>
