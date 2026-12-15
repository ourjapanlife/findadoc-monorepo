<template>
    <div class="flex flex-col gap-1">
        <label
            class="flex items-start gap-3"
            :class="props.canChange ? 'cursor-pointer' : 'cursor-not-allowed'"
        >
            <input
                type="checkbox"
                class="mt-0.5 size-5 shrink-0 accent-primary"
                :checked="props.checked"
                :disabled="!props.canChange || props.locked"
                :aria-describedby="helpId"
                :aria-busy="props.saving"
                :data-testid="props.testId"
                @change="toggle"
            >
            <span class="font-semibold text-primary-text">{{ props.label }}</span>
            <ButtonSpinner v-if="props.saving" />
        </label>
        <p
            :id="helpId"
            class="ml-8 text-sm text-primary-text-muted"
        >
            {{ props.help }}
            <template v-if="!props.canChange">
                {{ t('clinicAccount.cannotChange') }}
            </template>
        </p>
    </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'
import { useI18n } from '#imports'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'

/**
 * One add-on a clinic has or not. The box shows what the API saved: a click asks the parent to save
 * the new value, and the box changes only when the saved value comes back.
 */
const props = defineProps<{
    label: string
    help: string
    checked: boolean
    canChange: boolean
    /** This add-on's save is in flight: shows the spinner. */
    saving: boolean
    /** Any add-on's save is in flight: the box waits for it. */
    locked: boolean
    testId: string
}>()

const emit = defineEmits<{
    toggle: [enabled: boolean]
}>()

const { t } = useI18n()
const helpId = `clinic-add-on-help-${useId()}`

function toggle(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) {
        return
    }
    const enabled = event.target.checked
    event.target.checked = props.checked
    emit('toggle', enabled)
}
</script>
