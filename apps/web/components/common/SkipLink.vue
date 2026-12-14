<template>
    <a
        :href="`#${MAIN_CONTENT_ID}`"
        data-testid="skip-to-content"
        class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg
            focus:bg-primary-bg focus:px-4 focus:py-2 focus:font-semibold focus:text-primary focus:shadow-lg"
    >
        {{ t('common.skipToContent') }}
    </a>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MAIN_CONTENT_ID } from '~/utils/mainContent'

const { t } = useI18n()
</script>
