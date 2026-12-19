<template>
    <div class="flex min-h-dvh flex-col bg-primary-bg text-primary-text md:h-dvh md:overflow-hidden">
        <!--
            Tablet and desktop: the app fits the screen, and only one panel inside it scrolls (a
            list's rows or a form), so the header and actions stay in view and the window never
            shows a second scrollbar. Phones keep normal document scroll: a fixed panel would leave
            too little of a small screen for the rows.
        -->
        <a
            href="#main-content"
            class="sr-only focus:not-sr-only"
        >{{ t('common.skipToContent') }}</a>
        <AppHeader
            :app-name="t('admin.appName')"
            :badge="t('admin.badge')"
            testid="admin-top-nav"
            brand-testid="admin-logo"
        >
            <nav
                :aria-label="t('admin.nav.label')"
                class="hidden xl:block"
            >
                <ul class="flex items-center gap-1">
                    <li
                        v-for="entry in headerEntries"
                        :key="entry.id"
                    >
                        <NuxtLink
                            :to="entry.href"
                            :class="navLinkClass(entry)"
                            :aria-current="isAdminHeaderEntryActive(route.path, entry) ? 'page' : undefined"
                            :data-testid="`admin-nav-${entry.id}`"
                        >
                            {{ t(`admin.nav.${entry.id}`) }}
                        </NuxtLink>
                    </li>
                </ul>
            </nav>
            <template #actions>
                <!-- Below desktop width, the pages and sign-out are in the menu. -->
                <AppHeaderButton
                    class="max-xl:hidden"
                    icon="signOut"
                    :label="t('admin.signOut')"
                    data-testid="admin-sign-out"
                    @click="signOut"
                />
                <AdminMenu class="xl:hidden" />
            </template>
        </AppHeader>
        <!-- A page taller than the screen, such as a notice, scrolls here; moderation fills it exactly. -->
        <div class="flex flex-1 flex-col md:min-h-0 md:overflow-y-auto">
            <slot />
        </div>
    </div>
</template>

<script setup lang="ts">
import { adminHeaderEntries, isAdminHeaderEntryActive, type AdminHeaderEntry } from '~/utils/adminAccess'

const { t } = useI18n()
const route = useRoute()
const signOut = useAdminSignOut()
const entries = useAdminNavEntries()
// The verification queues share one header link; the queues' own tabs move between them.
const headerEntries = computed(() => adminHeaderEntries(entries.value))

function navLinkClass(entry: AdminHeaderEntry): string {
    const base = 'inline-flex h-10 items-center whitespace-nowrap rounded-lg px-3 font-medium transition-colors'

    return isAdminHeaderEntryActive(route.path, entry)
        ? `${base} bg-primary/10 text-primary-hover`
        : `${base} text-primary-text-muted hover:bg-accent-bg/60 hover:text-primary-text`
}
</script>
