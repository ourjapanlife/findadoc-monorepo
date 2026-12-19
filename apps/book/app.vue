<template>
    <NuxtLayout>
        <NuxtPage />
    </NuxtLayout>
    <AppToast />
    <ConfirmationDialog />
</template>

<script setup lang="ts">
import { initializeGqlClient } from '@findadoc/web-base/utils/graphql'
import { formatPageTitle } from '@findadoc/web-base/utils/site'

// Patients are never signed in. The client sends no token.
initializeGqlClient()

const { locale } = useI18n()

useHead({
    htmlAttrs: { lang: locale },
    titleTemplate: (title?: string) => formatPageTitle(title)
})
</script>
