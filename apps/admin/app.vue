<template>
    <AdminSession>
        <NuxtLayout>
            <NuxtPage />
        </NuxtLayout>
    </AdminSession>
    <AppToast />
    <ConfirmationDialog />
</template>

<script setup lang="ts">
import { initializeGqlClient } from '@findadoc/web-base/utils/graphql'

initializeGqlClient()

const { locale } = useI18n()

useHead({
    htmlAttrs: { lang: locale },
    titleTemplate: title => (title ? `${title} · Find a Doc admin` : 'Find a Doc admin')
})
</script>
