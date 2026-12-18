<template>
    <fieldset class="flex flex-col gap-2">
        <legend class="field-label">
            {{ legend }}
        </legend>
        <p
            v-if="hint"
            class="field-hint"
        >
            {{ hint }}
        </p>
        <div class="flex flex-wrap gap-2">
            <label
                v-for="option in options"
                :key="option.value"
                class="chip h-9 cursor-pointer gap-2 has-checked:border-primary has-checked:bg-primary/10
                    has-checked:text-primary"
            >
                <input
                    type="checkbox"
                    class="size-4 accent-primary"
                    :checked="selected.includes(option.value)"
                    :disabled="disabled"
                    :data-testid="`${testId}-${option.value}`"
                    @change="toggle(option.value, $event)"
                >
                <span>{{ option.label }}</span>
            </label>
        </div>
    </fieldset>
</template>

<script setup lang="ts" generic="T extends string">
/**
 * A list of choices as check chips. The model keeps the options' order, so a save sends the
 * same list however it was clicked, and keeps values from outside the list as they were.
 */
const props = defineProps<{
    legend: string
    hint?: string
    options: ReadonlyArray<{ value: T, label: string }>
    disabled?: boolean
    testId: string
}>()

const selected = defineModel<T[]>({ required: true })

function toggle(value: T, event: Event): void {
    const checked = event.target instanceof HTMLInputElement && event.target.checked
    const next = new Set(selected.value)
    if (checked) {
        next.add(value)
    } else {
        next.delete(value)
    }
    const offered = props.options.map(option => option.value)
    // Values this list does not offer stay, so several lists can share one model.
    selected.value = [
        ...selected.value.filter(option => !offered.includes(option)),
        ...offered.filter(option => next.has(option))
    ]
}
</script>
