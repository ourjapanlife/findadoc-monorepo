<template>
    <div
        class="flex flex-col gap-1.5"
        :data-testid="testId"
    >
        <span
            :id="labelId"
            class="inline-flex items-center gap-1 text-xs font-semibold text-primary-text-muted"
        >
            <slot name="icon" />
            {{ label }}
        </span>
        <slot :label-id="labelId" />
    </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'

/**
 * A small icon-and-word heading above a clinic's chips (insurance, services, languages), so each
 * row says what it lists. The default slot gets `labelId` to name its list with `aria-labelledby`.
 */
defineProps<{ label: string, testId?: string }>()

const labelId = `chip-group-${useId()}`
</script>
