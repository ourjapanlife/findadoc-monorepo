<template>
    <NuxtLayout>
        <div
            class="mx-auto flex w-full max-w-xl flex-col items-start gap-4 px-6 py-16"
            data-testid="book-error"
        >
            <h1 class="page-title-sm">
                {{ t('bookApp.notFoundTitle') }}
            </h1>
            <p class="text-primary-text-muted">
                {{ t('bookApp.notFoundBody') }}
            </p>
            <a
                :href="homeUrl"
                class="btn btn-primary"
                data-testid="book-error-home"
            >{{ t('bookApp.returnHome') }}</a>
        </div>
    </NuxtLayout>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { siteUrl } from '~/utils/siteLinks'

/**
 * A clinic the API does not know, and a Book page behind the preview gate without its cookie.
 * The way on is Find a Doc's home page.
 */
const { t, locale } = useI18n()
const homeUrl = computed(() => siteUrl('/', String(locale.value)))
</script>
