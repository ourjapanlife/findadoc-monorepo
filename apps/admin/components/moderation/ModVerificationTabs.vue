<template>
    <nav
        :aria-label="t('verification.tabsLabel')"
        data-testid="mod-verification-tabs"
    >
        <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
            <li
                v-for="tab in tabs"
                :key="tab.section"
            >
                <NuxtLink
                    :to="moderationListPath(tab.section)"
                    :class="tabClass(tab.section)"
                    :aria-current="isCurrent(tab.section) ? 'page' : undefined"
                    :data-testid="`mod-verification-tab-${tab.section}`"
                >
                    {{ tab.label }}
                    <span
                        v-if="tab.count !== null && tab.count > 0"
                        class="inline-flex min-w-6 items-center justify-center rounded-full bg-primary/15 px-2 py-0.5
                            text-xs font-semibold text-primary-hover"
                        :data-testid="`mod-verification-count-${tab.section}`"
                    >
                        {{ tab.count }}
                        <span class="sr-only">{{ t('verification.waiting') }}</span>
                    </span>
                </NuxtLink>
            </li>
        </ul>
    </nav>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from '#imports'
import { isAdminNavActive } from '~/utils/adminAccess'
import { MODERATION_SECTION, moderationListPath, type VerificationSection } from '~/utils/moderationRoutes'

/** Claims, change requests, and licenses: one row of tabs, each with how many wait. */
const { t } = useI18n()
const route = useRoute()
const { counts, refresh } = useVerificationCounts()

const tabs = computed(() => [
    {
        section: MODERATION_SECTION.claims,
        label: t('admin.nav.claims'),
        count: counts.value?.claims ?? null
    },
    {
        section: MODERATION_SECTION.changeRequests,
        label: t('admin.nav.change-requests'),
        count: counts.value?.changeRequests ?? null
    },
    {
        section: MODERATION_SECTION.licenseChecks,
        label: t('admin.nav.license-checks'),
        count: counts.value?.licenseChecks ?? null
    }
] satisfies { section: VerificationSection, label: string, count: number | null }[])

function isCurrent(section: VerificationSection): boolean {
    return isAdminNavActive(route.path, moderationListPath(section))
}

function tabClass(section: VerificationSection): string {
    const base = 'inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium'
    return isCurrent(section)
        ? `${base} border-primary bg-primary/10 text-primary-hover`
        : `${base} border-accent-bg text-primary-text hover:bg-accent-bg/40`
}

onMounted(() => {
    void refresh()
})
</script>
