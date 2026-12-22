<template>
    <ClinicsSession>
        <NuxtLayout>
            <NuxtPage />
        </NuxtLayout>
    </ClinicsSession>
    <AppToast />
    <ConfirmationDialog />
</template>

<script setup lang="ts">
import { initializeGqlClient } from '@findadoc/web-base/utils/graphql'

initializeGqlClient()

const { locale, t } = useI18n()

useHead({
    htmlAttrs: { lang: locale },
    titleTemplate: title => (title ? `${title} · ${t('clinicsApp.name')}` : t('clinicsApp.name'))
})
</script>
