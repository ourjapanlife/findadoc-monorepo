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
        <header
            data-testid="admin-top-nav"
            class="sticky top-0 z-30 w-full shrink-0 border-b border-accent-bg bg-primary-bg/90 backdrop-blur-md"
        >
            <div class="px-6 landscape:px-12">
                <div class="page-container flex h-16 items-center justify-between gap-4">
                    <NuxtLink
                        to="/"
                        data-testid="admin-logo"
                        :aria-current="route.path === '/' ? 'page' : undefined"
                        class="group flex shrink-0 items-center gap-2 rounded-lg"
                    >
                        <FindadocLogo
                            class="size-9 shrink-0 fill-primary transition-colors group-hover:fill-primary-hover"
                        />
                        <span
                            class="text-base leading-none font-semibold text-primary transition-colors
                                group-hover:text-primary-hover"
                        >
                            {{ t('common.siteName') }}
                        </span>
                        <span
                            class="rounded-md bg-primary/10 px-2 py-1 text-xs leading-none font-semibold
                                text-primary-hover"
                        >
                            {{ t('admin.badge') }}
                        </span>
                    </NuxtLink>
                    <nav
                        :aria-label="t('admin.nav.label')"
                        class="hidden lg:block"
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
                    <button
                        type="button"
                        class="hidden h-10 shrink-0 items-center rounded-lg px-3 font-medium whitespace-nowrap
                            text-primary-text-muted transition-colors hover:bg-accent-bg/60 hover:text-primary-text
                            lg:inline-flex"
                        data-testid="admin-sign-out"
                        @click="signOut"
                    >
                        {{ t('admin.signOut') }}
                    </button>
                    <AdminMenu class="lg:hidden" />
                </div>
            </div>
        </header>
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
