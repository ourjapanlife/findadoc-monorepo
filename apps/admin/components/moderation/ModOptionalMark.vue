<template>
    <span
        class="ml-1 font-normal text-primary-text-muted"
        data-testid="mod-optional-mark"
    >({{ t('modInputField.optional') }})</span>
</template>

<script setup lang="ts">
import { useI18n } from '#imports'

/** Marks a label or legend as optional, for the form's "required unless marked optional" rule. */
const { t } = useI18n()
</script>
