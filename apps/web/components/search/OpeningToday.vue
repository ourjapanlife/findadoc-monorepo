<template>
    <p
        v-if="today"
        class="m-0 flex items-center gap-1.5 text-sm"
        :class="today.closed ? 'text-primary-text-muted' : 'text-primary-text'"
        data-testid="opening-today"
    >
        <svg
            class="size-4 shrink-0 stroke-current"
            viewBox="0 0 24 24"
            fill="none"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <circle
                cx="12"
                cy="12"
                r="9"
            />
            <path d="M12 7v5l3 2" />
        </svg>
        <template v-if="today.closed">
            {{ today.text }}
        </template>
        <i18n-t
            v-else
            :keypath="today.keypath"
            tag="span"
            scope="global"
        >
            <template #times>
                <template
                    v-for="(range, index) in today.ranges"
                    :key="range"
                >
                    <span class="whitespace-nowrap">{{ range }}</span>{{ index < today.ranges.length - 1 ? ', ' : '' }}
                </template>
            </template>
        </i18n-t>
    </p>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { OpeningHours } from '@findadoc/graphql'
import { useJapanToday } from '~/composables/useJapanToday'
import { todayHours } from '@findadoc/web-base/utils/openingHours'

/**
 * One line with today's hours in Japan time, or "Closed today". Unknown hours show nothing, and so
 * does the prerendered HTML: the date is read in the browser (`useJapanToday`). Each time range
 * stays on one line, so a wrap falls only between ranges.
 */
const props = defineProps<{
    hours: readonly OpeningHours[] | null | undefined
}>()

const { t } = useI18n()
const dateKey = useJapanToday()

const today = computed(() => (dateKey.value ? todayHours(props.hours, dateKey.value, t) : null))
</script>
