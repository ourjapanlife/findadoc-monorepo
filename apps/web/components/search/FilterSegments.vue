<template>
    <!--
        One answer from a short fixed list, "Any" first (#336). Radio inputs keep keyboard and
        screen-reader use native: arrow keys move between the choices. Each choice is an equal
        segment with a solid divider, and the picked one fills with the brand color.
    -->
    <fieldset
        class="m-0 min-w-0 border-0 p-0"
        :data-testid="testId"
    >
        <legend class="field-label">
            {{ legend }}
        </legend>
        <div class="flex w-full rounded-full border border-border-strong bg-secondary-bg">
            <label
                v-for="option in options"
                :key="option.value"
                :data-testid="`${testId}-${option.value || 'any'}`"
                class="relative flex min-h-10 min-w-0 flex-1 cursor-pointer items-center justify-center px-3 py-1.5
                    text-center text-sm/tight font-medium text-primary-text transition-colors not-first:border-l
                    not-first:border-border-strong first:rounded-l-full last:rounded-r-full hover:bg-primary/5
                    has-checked:bg-primary has-checked:text-primary-text-inverted has-focus-visible:z-10
                    has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
            >
                <!--
                    A plain form field when `name` is given: the prerendered homepage form reads it
                    with FormData, so a choice made before hydration is kept. Any starts checked.
                -->
                <input
                    v-if="name"
                    class="sr-only"
                    type="radio"
                    :name="name"
                    :value="option.value"
                    :checked="option.value === ''"
                >
                <input
                    v-else
                    v-model="selected"
                    class="sr-only"
                    type="radio"
                    :name="groupName"
                    :value="option.value"
                >
                <span>{{ option.label }}</span>
            </label>
        </div>
        <p
            v-if="hint"
            class="field-hint"
        >
            {{ hint }}
        </p>
    </fieldset>
</template>

<script setup lang="ts">
import { useId } from 'vue'

defineProps<{
    legend: string
    /** `value: ''` is "Any". */
    options: readonly { value: string, label: string }[]
    testId: string
    hint?: string
    /** The form field name, for a form read on submit instead of a v-model. */
    name?: string
}>()

const selected = defineModel<string>({ default: '' })
const groupName = `filter-segments-${useId()}`
</script>
