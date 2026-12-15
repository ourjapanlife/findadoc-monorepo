<template>
    <fieldset
        class="flex flex-col gap-2"
        data-testid="mod-facility-location-kind"
    >
        <legend class="field-label">
            {{ t('modFacilitySection.locationKindLabel') }}
        </legend>
        <div class="inline-flex w-fit overflow-hidden rounded-lg border border-border-strong">
            <label
                v-for="option in options"
                :key="option.testId"
                class="flex cursor-pointer items-center gap-2 px-4 py-2 text-sm text-primary-text
                    has-checked:bg-primary has-checked:text-primary-text-inverted
                    has-focus-visible:ring-2 has-focus-visible:ring-primary has-disabled:cursor-default"
            >
                <input
                    v-model="online"
                    class="sr-only"
                    type="radio"
                    :name="name"
                    :value="option.online"
                    :disabled="!isEditing"
                    :data-testid="option.testId"
                >
                {{ option.label }}
            </label>
        </div>
        <p class="text-sm text-primary-text-muted">
            {{ t('modFacilitySection.onlineHint') }}
        </p>
    </fieldset>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from '#imports'
import { useModerationFormEditing } from '~/composables/useModerationFormMode'

/** Physical clinic or online only. It comes first, because an online clinic skips the address and pin. */
const online = defineModel<boolean>({ required: true })

const { t } = useI18n()
const isEditing = useModerationFormEditing()
const name = `mod-facility-location-kind-${useId()}`

const options = computed(() => [
    {
        online: false,
        label: t('modFacilitySection.locationInPerson'),
        testId: 'mod-facility-location-in-person'
    },
    {
        online: true,
        label: t('modFacilitySection.locationOnline'),
        testId: 'mod-facility-section-online'
    }
])
</script>
