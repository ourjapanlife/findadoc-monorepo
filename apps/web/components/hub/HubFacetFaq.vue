<template>
    <section
        v-if="entries.length"
        class="flex max-w-3xl flex-col gap-3"
        data-testid="hub-facet-faq"
    >
        <h2 class="text-lg font-semibold text-primary-text">
            {{ t('hubPage.faqHeading') }}
        </h2>
        <dl class="m-0 flex flex-col gap-3">
            <div
                v-for="entry in entries"
                :key="entry.question"
                class="flex flex-col gap-1"
            >
                <dt class="text-sm font-semibold text-primary-text">
                    {{ entry.question }}
                </dt>
                <dd class="m-0 text-sm/relaxed text-primary-text">
                    {{ entry.answer }}
                </dd>
            </div>
        </dl>
    </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { FaqEntry } from '~/utils/structuredData'

defineProps<{
    /** Built by `facetFaqEntries`, so the page and its FAQPage JSON-LD say the same thing (#371). */
    entries: FaqEntry[]
}>()

const { t } = useI18n()
</script>
