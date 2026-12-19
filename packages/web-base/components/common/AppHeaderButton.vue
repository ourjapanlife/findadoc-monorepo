<template>
    <component
        :is="to === undefined ? 'button' : NuxtLink"
        :type="to === undefined ? 'button' : undefined"
        :to="to"
        class="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-2.5 font-medium whitespace-nowrap
            text-primary-text-muted transition-colors hover:bg-accent-bg/60 hover:text-primary-text sm:px-3"
    >
        <svg
            class="size-5 shrink-0 stroke-current"
            viewBox="0 0 24 24"
            fill="none"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <path :d="ICON_PATHS[icon]" />
        </svg>
        <span class="sr-only sm:not-sr-only">{{ label }}</span>
    </component>
</template>

<script setup lang="ts">
import { NuxtLink } from '#components'

/**
 * One action in AppHeader: sign out, or a link such as switch clinic. An icon and a label, with
 * only the icon on a phone; a link when `to` is set, else a button.
 */
defineProps<{
    label: string
    icon: 'signOut' | 'switch'
    to?: string
}>()

const ICON_PATHS = {
    signOut: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    switch: 'M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4'
} as const
</script>
