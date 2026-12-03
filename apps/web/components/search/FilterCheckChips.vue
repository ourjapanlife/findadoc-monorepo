<template>
    <!-- Any number of answers (#336). None checked is "Any". Each chip is a native checkbox. -->
    <fieldset
        class="m-0 min-w-0 border-0 p-0"
        :data-testid="testId"
    >
        <legend class="field-label">
            {{ legend }}
        </legend>
        <div class="flex flex-wrap gap-2">
            <label
                v-for="option in options"
                :key="option.value"
                :data-testid="`${testId}-${option.value}`"
                class="chip h-10 cursor-pointer justify-center gap-1.5 border-border-strong px-3.5 transition-colors
                    hover:border-primary has-checked:border-primary has-checked:bg-primary
                    has-checked:text-primary-text-inverted has-focus-visible:outline-2 has-focus-visible:outline-offset-2
                    has-focus-visible:outline-primary"
            >
                <input
                    v-model="selected"
                    class="peer sr-only"
                    type="checkbox"
                    :value="option.value"
                >
                <svg
                    class="hidden size-4 shrink-0 stroke-current peer-checked:block"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <path d="m5 12 5 5 9-10" />
                </svg>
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
defineProps<{
    legend: string
    options: readonly { value: string, label: string }[]
    testId: string
    hint?: string
}>()

const selected = defineModel<string[]>({ required: true })
</script>
