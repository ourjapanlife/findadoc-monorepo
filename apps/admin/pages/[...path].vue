<template>
    <AdminNotice
        :title="t('admin.notFound.title')"
        :message="t('admin.notFound.message')"
    >
        <NuxtLink
            to="/"
            class="btn btn-secondary mt-6"
        >
            {{ t('admin.notFound.home') }}
        </NuxtLink>
    </AdminNotice>
</template>

<script setup lang="ts">
// Every path renders inside the session gate, so an unknown one never shows before sign-in.
const { t } = useI18n()

useHead({ title: () => t('admin.notFound.title') })
</script>
