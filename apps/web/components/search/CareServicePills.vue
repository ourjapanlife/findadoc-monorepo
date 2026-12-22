<template>
    <LabeledChipGroup
        v-if="labels.length"
        :label="t('careServices.listLabel')"
        test-id="facility-care-services"
    >
        <template #icon>
            <SVGHospitalIcon
                class="size-3.5 shrink-0"
                aria-hidden="true"
            />
        </template>
        <template #default="{ labelId }">
            <ul
                class="m-0 flex list-none flex-wrap gap-1.5 p-0"
                :aria-labelledby="labelId"
            >
                <li
                    v-for="label in labels"
                    :key="label"
                    class="chip chip-primary h-7 px-2.5 text-xs"
                >
                    {{ label }}
                </li>
            </ul>
        </template>
    </LabeledChipGroup>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CareService } from '@findadoc/graphql'
import { normalizeCareServices } from '@findadoc/utils'
import LabeledChipGroup from '~/components/search/LabeledChipGroup.vue'
import SVGHospitalIcon from '@findadoc/web-base/assets/icons/hospital-facility-icon.svg'
import { CARE_SERVICE_LABEL_KEYS } from '@findadoc/web-base/utils/careServices'

/** The services a clinic lists under a "Services" heading, tinted apart from the language chips. Unknown shows nothing. */
const props = defineProps<{ services: readonly CareService[] | null | undefined }>()

const { t } = useI18n()

const labels = computed(() => normalizeCareServices(props.services ?? [])
    .map(service => t(CARE_SERVICE_LABEL_KEYS[service])))
</script>
