<template>
    <!-- A heading inside <summary> is flattened into its button, so the real heading sits just before it. -->
    <component
        :is="`h${headingLevel ?? 3}`"
        :id="headingId"
        class="sr-only"
    >
        {{ title }}
    </component>
    <details
        v-bind="$attrs"
        :id="id"
        class="group overflow-hidden rounded-lg border border-accent-bg bg-primary-bg"
        :aria-labelledby="headingId"
        open
    >
        <summary
            class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3
                md:px-5 [&::-webkit-details-marker]:hidden"
        >
            <span class="flex min-w-0 items-center gap-3">
                <span
                    class="h-5 w-1 shrink-0 rounded-full"
                    :class="tone === 'healthcare' ? 'bg-accent' : 'bg-primary'"
                    aria-hidden="true"
                />
                <span class="m-0 text-base font-semibold tracking-tight text-primary-text">
                    {{ title }}
                </span>
            </span>
            <svg
                class="size-4 shrink-0 text-primary-text-muted transition-transform group-open:rotate-180"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                aria-hidden="true"
            >
                <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M6 8l4 4 4-4"
                />
            </svg>
        </summary>
        <div class="px-4 pt-3 pb-4 md:px-5">
            <slot />
        </div>
    </details>
</template>

<script setup lang="ts">
import { useId } from 'vue'

/**
 * A collapsible form section. Its title is a real heading (h3 unless the page needs another level),
 * kept outside the <summary> toggle so screen readers can find it.
 */
defineOptions({ inheritAttrs: false })
defineProps<{
    title: string
    headingLevel?: 2 | 3 | 4
    id?: string
    tone?: 'facility' | 'healthcare'
}>()

const headingId = useId()
</script>
