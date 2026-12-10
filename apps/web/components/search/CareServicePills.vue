<template>
    <div
        v-if="labels.length"
        class="flex flex-wrap items-center gap-1.5"
        data-testid="facility-care-services"
    >
        <span
            :id="headingId"
            class="inline-flex items-center gap-1 text-xs font-semibold text-primary"
            data-testid="facility-care-services-label"
        >
            <svg
                class="size-3.5 shrink-0 stroke-current"
                viewBox="0 0 24 24"
                fill="none"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
            >
                <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z" />
            </svg>
            {{ t('careServices.listLabel') }}
        </span>
        <ul
            class="m-0 flex list-none flex-wrap gap-1.5 p-0"
            :aria-labelledby="headingId"
        >
            <li
                v-for="label in labels"
                :key="label"
                class="chip chip-primary h-7 px-2.5 text-xs"
            >
                {{ label }}
            </li>
        </ul>
    </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CareService } from '@findadoc/graphql'
import { normalizeCareServices } from '@findadoc/utils'
import { CARE_SERVICE_LABEL_KEYS } from '~/utils/careServices'

/**
 * The services a clinic lists, in display order, under a "Services" label and tinted so they read
 * apart from the grey language chips. Unknown shows nothing.
 */
const props = defineProps<{ services: readonly CareService[] | null | undefined }>()

const { t } = useI18n()
const headingId = `facility-care-services-${useId()}`

const labels = computed(() => normalizeCareServices(props.services ?? [])
    .map(service => t(CARE_SERVICE_LABEL_KEYS[service])))
</script>
