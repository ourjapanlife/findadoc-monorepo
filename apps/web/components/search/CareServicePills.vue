<template>
    <ul
        v-if="labels.length"
        class="m-0 flex list-none flex-wrap gap-1.5 p-0"
        :aria-label="t('careServices.listLabel')"
        data-testid="facility-care-services"
    >
        <li
            v-for="label in labels"
            :key="label"
            class="chip h-7 px-2.5 text-xs"
        >
            {{ label }}
        </li>
    </ul>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CareService } from '@findadoc/graphql'
import { normalizeCareServices } from '@findadoc/utils'
import { CARE_SERVICE_LABEL_KEYS } from '~/utils/careServices'

/** The services a clinic lists, as neutral pills in display order (#430). Unknown shows nothing. */
const props = defineProps<{ services: readonly CareService[] | null | undefined }>()

const { t } = useI18n()

const labels = computed(() => normalizeCareServices(props.services ?? [])
    .map(service => t(CARE_SERVICE_LABEL_KEYS[service])))
</script>
