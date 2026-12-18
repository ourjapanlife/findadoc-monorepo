<template>
    <section
        class="flex flex-col gap-3 rounded-lg border border-accent-bg bg-primary-bg p-4"
        :aria-labelledby="headingId"
        :data-testid="testId"
    >
        <h3
            :id="headingId"
            class="text-base font-semibold text-primary-text"
        >
            {{ t('verification.decision.heading') }}
        </h3>
        <div class="flex flex-col">
            <label
                :for="noteId"
                class="field-label"
            >
                {{ t('verification.decision.noteLabel') }}
            </label>
            <p
                :id="noteHelpId"
                class="mb-1.5 text-xs text-primary-text-muted"
            >
                {{ noteHelp }}
            </p>
            <textarea
                :id="noteId"
                ref="noteElement"
                v-model="note"
                v-auto-grow
                class="field field-textarea"
                :maxlength="DECISION_NOTE_MAX"
                :disabled="busy"
                :aria-invalid="noteError === '' ? undefined : 'true'"
                :aria-describedby="noteError === '' ? noteHelpId : `${noteHelpId} ${noteErrorId}`"
                :data-testid="`${testId}-note`"
                @input="noteError = ''"
            />
            <p
                v-if="noteError !== ''"
                :id="noteErrorId"
                class="field-error"
                role="alert"
                :data-testid="`${testId}-note-error`"
            >
                {{ noteError }}
            </p>
        </div>
        <p
            v-if="approveBlockedReason"
            class="m-0 text-sm text-primary-text-muted"
            :data-testid="`${testId}-blocked`"
        >
            {{ approveBlockedReason }}
        </p>
        <div class="flex flex-wrap gap-2">
            <button
                type="button"
                class="btn btn-primary btn-sm"
                :disabled="busy || Boolean(approveBlockedReason)"
                :aria-busy="busy && pendingChoice === 'approve'"
                :data-testid="`${testId}-approve`"
                @click="approve"
            >
                <ButtonSpinner v-if="busy && pendingChoice === 'approve'" />
                {{ approveLabel }}
            </button>
            <button
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="busy"
                :aria-busy="busy && pendingChoice === 'reject'"
                :data-testid="`${testId}-reject`"
                @click="reject"
            >
                <ButtonSpinner v-if="busy && pendingChoice === 'reject'" />
                {{ rejectLabel }}
            </button>
        </div>
    </section>
</template>

<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from '#imports'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { vAutoGrow } from '~/composables/useAutoGrowTextarea'
import { DECISION_NOTE_MAX, decisionNoteProblem } from '~/utils/listingVerification'

/**
 * Approve or reject with a note, for every verification queue. Rejecting needs a note, because the
 * person who asked reads it. Approving asks for confirmation first, in the shared dialog.
 */
const props = defineProps<{
    approveLabel: string
    rejectLabel: string
    /** Who reads the note, such as "The claimant sees this note if you reject." */
    noteHelp: string
    confirmTitle: string
    confirmMessage: string
    /** Shown instead of a working Approve button, such as "Pick the city first." */
    approveBlockedReason?: string
    testId: string
    /** Sends the decision. The dialog keeps its spinner until it answers. */
    decide: (approve: boolean, note: string) => Promise<void>
}>()

const { t } = useI18n()
const uid = useId()
const headingId = `decision-heading-${uid}`
const noteId = `decision-note-${uid}`
const noteHelpId = `${noteId}-help`
const noteErrorId = `${noteId}-error`
const note = ref('')
const noteError = ref('')
const busy = ref(false)
const pendingChoice = ref<'approve' | 'reject' | null>(null)
const noteElement = ref<HTMLTextAreaElement | null>(null)

/** True when the note may go with this choice. Otherwise it says why and moves focus to the note. */
function noteIsReady(approve: boolean): boolean {
    const problem = decisionNoteProblem(approve, note.value)
    if (problem === null) {
        noteError.value = ''
        return true
    }
    noteError.value = problem === 'required'
        ? t('verification.decision.noteRequired')
        : t('verification.decision.noteTooLong', { max: DECISION_NOTE_MAX })
    noteElement.value?.focus()
    return false
}

async function send(approve: boolean): Promise<void> {
    if (busy.value) {
        return
    }
    busy.value = true
    pendingChoice.value = approve ? 'approve' : 'reject'
    try {
        await props.decide(approve, note.value)
    } finally {
        busy.value = false
        pendingChoice.value = null
    }
}

function approve(): void {
    if (props.approveBlockedReason || !noteIsReady(true)) {
        return
    }
    useNuxtApp().$withConfirmation(() => send(true), {
        title: props.confirmTitle,
        message: props.confirmMessage,
        textConfirm: props.approveLabel,
        textCancel: t('common.cancel')
    })
}

function reject(): void {
    if (noteIsReady(false)) {
        void send(false)
    }
}
</script>
