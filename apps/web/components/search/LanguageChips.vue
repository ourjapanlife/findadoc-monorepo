<template>
    <LabeledChipGroup
        v-if="names.length"
        :label="t('search.languagesSpoken')"
        :test-id="testId"
    >
        <template #icon>
            <SVGTranslateIcon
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
                    v-for="name in names"
                    :key="name"
                    class="chip h-7 px-2.5 text-xs"
                >
                    {{ name }}
                </li>
            </ul>
            <!-- Clinic-level languages are not a promise about any one doctor. -->
            <p
                v-if="clinicCaveat"
                class="m-0 text-xs text-primary-text-muted"
                data-testid="facility-languages-caveat"
            >
                {{ t('search.clinicLanguagesCaveat') }}
            </p>
        </template>
    </LabeledChipGroup>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import LabeledChipGroup from '~/components/search/LabeledChipGroup.vue'
import SVGTranslateIcon from '@findadoc/web-base/assets/icons/translate-icon.svg'

/**
 * Language names as neutral chips under a "Languages spoken" heading. `clinicCaveat` adds the
 * note that a clinic's own languages are not a promise about every doctor. Empty shows nothing.
 */
defineProps<{ names: readonly string[], testId?: string, clinicCaveat?: boolean }>()

const { t } = useI18n()
</script>
