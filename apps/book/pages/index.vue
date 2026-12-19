<template>
    <div />
</template>

<script setup lang="ts">
import { definePageMeta, navigateTo } from '#imports'
import { useI18n } from 'vue-i18n'
import { siteUrl } from '~/utils/siteLinks'

/** The app has no home page: a patient books from a clinic's own link. Its root goes to Find a Doc. */
definePageMeta({
    ssr: false
})

const { locale } = useI18n()
await navigateTo(siteUrl('/', String(locale.value)), { replace: true, external: true })
</script>
