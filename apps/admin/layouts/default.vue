<template>
    <div class="min-h-screen bg-primary-bg text-primary-text">
        <a
            href="#main-content"
            class="sr-only focus:not-sr-only"
        >{{ t('common.skipToContent') }}</a>
        <header class="border-b border-border-strong">
            <div class="page-container flex flex-wrap items-center justify-between gap-4 py-3">
                <NuxtLink
                    to="/"
                    class="font-semibold"
                >
                    {{ t('admin.appName') }}
                </NuxtLink>
                <nav :aria-label="t('admin.nav.label')">
                    <ul class="flex flex-wrap gap-4">
                        <li
                            v-for="entry in entries"
                            :key="entry.id"
                        >
                            <a
                                :href="entry.href"
                                class="link"
                                :data-testid="`admin-nav-${entry.id}`"
                            >{{ t(`admin.nav.${entry.id}`) }}</a>
                        </li>
                    </ul>
                </nav>
                <button
                    type="button"
                    class="btn btn-ghost btn-sm"
                    data-testid="admin-sign-out"
                    @click="signOut"
                >
                    {{ t('admin.signOut') }}
                </button>
            </div>
        </header>
        <slot />
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n()
const signOut = useAdminSignOut()
const entries = useAdminNavEntries()
</script>
