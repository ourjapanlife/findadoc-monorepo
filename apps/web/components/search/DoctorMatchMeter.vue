<template>
    <!--
        "2 of 6 doctors match" with a bar that fills by the same share (#336). The text says it all,
        so the bar is hidden from screen readers.
    -->
    <div
        :data-testid="testId"
        class="flex min-w-0 flex-col gap-1.5"
    >
        <p
            :data-testid="`${testId}-text`"
            aria-live="polite"
            class="m-0 text-sm font-medium text-primary"
        >
            {{ text }}
        </p>
        <div
            class="h-1.5 w-full max-w-64 overflow-hidden rounded-full bg-accent-bg"
            aria-hidden="true"
        >
            <div
                class="h-full rounded-full bg-primary transition-[width] duration-300"
                :style="{ width: `${percent}%` }"
            />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
    text: string
    matching: number
    total: number
    testId: string
}>()

const percent = computed(() => (props.total > 0 ? Math.round(props.matching / props.total * 100) : 0))
</script>
