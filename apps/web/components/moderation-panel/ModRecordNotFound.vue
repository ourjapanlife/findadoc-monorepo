<template>
    <div
        role="alert"
        class="flex flex-col items-start gap-2 rounded-xl border border-error bg-error/10 p-4 text-primary-text"
        data-testid="mod-record-not-found"
    >
        <p class="font-bold">
            {{ t('modForm.notFoundTitle') }}
        </p>
        <p>{{ t('modForm.notFoundMessage') }}</p>
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n()
</script>
