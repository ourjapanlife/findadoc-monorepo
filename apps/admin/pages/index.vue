<template>
    <main
        id="main-content"
        class="page-container page-section"
    >
        <h1 class="page-title">
            {{ t('admin.home.title') }}
        </h1>
        <p class="section-lead mt-2">
            {{ t('admin.home.lead') }}
        </p>
        <ul class="mt-8 grid gap-4 sm:grid-cols-2">
            <li
                v-for="entry in entries"
                :key="entry.id"
                class="card p-5"
            >
                <NuxtLink
                    :to="entry.href"
                    class="link font-semibold"
                    :data-testid="`admin-home-${entry.id}`"
                >
                    {{ t(`admin.nav.${entry.id}`) }}
                </NuxtLink>
                <p class="mt-1 text-sm text-primary-text-muted">
                    {{ t(`admin.home.${entry.id}`) }}
                </p>
            </li>
        </ul>
    </main>
</template>

<script setup lang="ts">
const { t } = useI18n()
const entries = useAdminNavEntries()

useHead({ title: () => t('admin.home.title') })
</script>
