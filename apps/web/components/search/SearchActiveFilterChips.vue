<template>
    <!--
        Every filter in force, one removable chip each (#336), so the visitor can see and undo
        them without opening the bar.
    -->
    <div
        v-if="chips.length"
        class="flex flex-wrap items-center gap-2"
    >
        <ul
            data-testid="search-filter-summary"
            :aria-label="t('search.activeFilters')"
            class="m-0 flex list-none flex-wrap items-center gap-2 p-0"
        >
            <li
                v-for="chip in chips"
                :key="chip.key"
                :data-testid="`search-filter-chip-${chip.key}`"
                class="chip chip-primary h-8 gap-1 py-0 pr-1 pl-3"
            >
                <span class="leading-none">{{ chip.label }}</span>
                <button
                    type="button"
                    class="inline-flex size-6 shrink-0 items-center justify-center rounded-full transition-colors
                        hover:bg-primary/15 focus-visible:outline-2 focus-visible:outline-primary"
                    :aria-label="t('search.removeFilter', { label: chip.label })"
                    @click="emit('remove', chip.key)"
                >
                    <svg
                        class="size-3.5 stroke-current"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke-width="2.5"
                        stroke-linecap="round"
                        aria-hidden="true"
                    >
                        <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                </button>
            </li>
        </ul>
        <button
            v-if="chips.length > 1"
            type="button"
            data-testid="search-filter-chips-clear"
            class="h-8 rounded-full px-2 text-sm font-medium text-primary underline-offset-2 hover:underline"
            @click="emit('clear')"
        >
            {{ t('search.clearFilters') }}
        </button>
    </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
    chips: readonly { key: string, label: string }[]
}>()

const emit = defineEmits<{
    remove: [key: string]
    clear: []
}>()

const { t } = useI18n()
</script>
