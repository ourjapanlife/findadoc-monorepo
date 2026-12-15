<template>
    <div class="min-h-screen bg-primary-bg text-primary-text">
        <a
            href="#main-content"
            class="sr-only focus:not-sr-only"
        >{{ t('common.skipToContent') }}</a>
        <header
            data-testid="admin-top-nav"
            class="sticky top-0 z-30 w-full border-b border-accent-bg bg-primary-bg/90 backdrop-blur-md"
        >
            <div class="px-6 landscape:px-12">
                <div class="page-container flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
                    <NuxtLink
                        to="/"
                        data-testid="admin-logo"
                        :aria-current="route.path === '/' ? 'page' : undefined"
                        class="group flex shrink-0 items-center gap-2 rounded-lg"
                    >
                        <AdminLogo
                            class="size-9 shrink-0 fill-primary transition-colors group-hover:fill-primary-hover"
                        />
                        <span
                            class="sr-only text-base leading-none font-semibold text-primary transition-colors
                                group-hover:text-primary-hover sm:not-sr-only"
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
                        class="order-last w-full overflow-x-auto lg:order-0 lg:w-auto"
                    >
                        <ul class="flex items-center gap-1">
                            <li
                                v-for="entry in entries"
                                :key="entry.id"
                            >
                                <NuxtLink
                                    :to="entry.href"
                                    :external="entry.external"
                                    :class="navLinkClass(entry.href)"
                                    :aria-current="isActive(entry.href) ? 'page' : undefined"
                                    :data-testid="`admin-nav-${entry.id}`"
                                >
                                    {{ t(`admin.nav.${entry.id}`) }}
                                </NuxtLink>
                            </li>
                        </ul>
                    </nav>
                    <button
                        type="button"
                        class="inline-flex h-10 items-center rounded-lg px-3 font-medium text-primary-text-muted
                            transition-colors hover:bg-accent-bg/60 hover:text-primary-text"
                        data-testid="admin-sign-out"
                        @click="signOut"
                    >
                        {{ t('admin.signOut') }}
                    </button>
                </div>
            </div>
        </header>
        <slot />
    </div>
</template>

<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const signOut = useAdminSignOut()
const entries = useAdminNavEntries()

function isActive(href: string): boolean {
    return href.startsWith('/') && (route.path === href || route.path.startsWith(`${href}/`))
}

function navLinkClass(href: string): string {
    const base = 'inline-flex h-10 items-center whitespace-nowrap rounded-lg px-3 font-medium transition-colors'

    return isActive(href)
        ? `${base} bg-primary/10 text-primary-hover`
        : `${base} text-primary-text-muted hover:bg-accent-bg/60 hover:text-primary-text`
}
</script>
