<template>
    <div
        class="flex flex-col gap-2 rounded-lg border border-accent-bg bg-secondary-bg p-3"
        :data-testid="`${testId}-${row.field}`"
    >
        <h4 class="text-sm font-semibold text-primary-text">
            {{ t(row.labelKey) }}
        </h4>
        <div class="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-start">
            <div class="flex flex-col gap-1">
                <span class="text-xs font-semibold tracking-wide text-primary-text-muted uppercase">
                    {{ t('verification.now') }}
                </span>
                <p
                    v-if="row.before.length === 0"
                    class="m-0 text-sm text-primary-text-muted italic"
                >
                    {{ t('verification.empty') }}
                </p>
                <p
                    v-for="line in row.before"
                    :key="line"
                    class="m-0 text-sm wrap-anywhere text-primary-text"
                    :data-testid="`${testId}-${row.field}-before`"
                >
                    {{ line }}
                </p>
            </div>
            <span
                class="hidden pt-5 text-lg text-primary-text-muted md:block"
                aria-hidden="true"
            >→</span>
            <div class="flex flex-col gap-1">
                <span class="text-xs font-semibold tracking-wide text-primary uppercase">
                    {{ t('verification.requested') }}
                </span>
                <p
                    v-if="row.after.length === 0"
                    class="m-0 text-sm text-primary-text-muted italic"
                >
                    {{ t('verification.empty') }}
                </p>
                <p
                    v-for="line in row.after"
                    :key="line"
                    class="m-0 text-sm font-semibold wrap-anywhere text-primary-text"
                    :data-testid="`${testId}-${row.field}-after`"
                >
                    {{ line }}
                </p>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'
import type { VerificationChangeRow } from '~/utils/listingVerification'

/** One requested field: what the listing or profile says now, and what was asked for. */
defineProps<{
    row: VerificationChangeRow
    testId: string
}>()

const { t } = useI18n()
</script>
