<template>
    <ModerationWorkspace v-if="canOpen" />
    <AdminNotice
        v-else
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
import { canOpenAdminSection } from '~/utils/adminAccess'
import { moderationRoute } from '~/utils/moderationRoutes'

// One page for every moderation path, so moving between a list and a form keeps the stores and the
// list where they were, as one page did on the site.
definePageMeta({ key: 'moderation' })

const { t } = useI18n()
const route = useRoute()
const scopes = useAdminScopes()
const target = computed(() => moderationRoute(route.path))
const canOpen = computed(() => target.value !== null && canOpenAdminSection(scopes.value, target.value.view))

useHead({
    title: () => (canOpen.value && target.value !== null
        ? t(`admin.nav.${target.value.view}`)
        : t('admin.notFound.title'))
})
</script>
