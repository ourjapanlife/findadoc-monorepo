<template>
    <div class="flex items-center">
        <button
            type="button"
            :aria-label="t('common.menu')"
            :aria-expanded="isOpen"
            aria-controls="admin-menu-panel"
            class="inline-flex size-11 items-center justify-center rounded-lg transition-colors hover:bg-accent-bg/60"
            data-testid="admin-menu-button"
            @click="isOpen = true"
        >
            <svg
                class="size-6 stroke-primary"
                viewBox="0 0 24 24"
                fill="none"
                stroke-width="2.5"
                stroke-linecap="round"
                aria-hidden="true"
            >
                <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
        </button>

        <Teleport to="body">
            <Transition
                enter-active-class="transition-opacity duration-200"
                enter-from-class="opacity-0"
                leave-active-class="transition-opacity duration-150"
                leave-to-class="opacity-0"
            >
                <div
                    v-show="isOpen"
                    class="fixed inset-0 z-40 bg-scrim/50 lg:hidden"
                    aria-hidden="true"
                    @click="close"
                />
            </Transition>

            <Transition
                enter-active-class="transition-transform duration-250 ease-out"
                enter-from-class="translate-x-full"
                leave-active-class="transition-transform duration-200 ease-in"
                leave-to-class="translate-x-full"
            >
                <div
                    v-show="isOpen"
                    id="admin-menu-panel"
                    ref="panelRef"
                    role="dialog"
                    aria-modal="true"
                    :aria-label="t('common.menu')"
                    data-testid="admin-menu"
                    class="fixed inset-y-0 right-0 z-50 flex w-80 max-w-[88vw] flex-col border-l border-accent-bg
                        bg-primary-bg shadow-overlay lg:hidden"
                >
                    <div class="flex h-16 shrink-0 items-center justify-between border-b border-accent-bg px-4">
                        <span class="font-semibold text-primary">{{ t('admin.appName') }}</span>
                        <button
                            ref="closeButtonRef"
                            type="button"
                            :aria-label="t('common.close')"
                            class="inline-flex size-11 items-center justify-center rounded-lg transition-colors
                                hover:bg-accent-bg/60"
                            data-testid="admin-menu-close"
                            @click="close"
                        >
                            <svg
                                class="size-5 stroke-primary"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke-width="2.5"
                                stroke-linecap="round"
                                aria-hidden="true"
                            >
                                <path d="M6 6l12 12M18 6L6 18" />
                            </svg>
                        </button>
                    </div>

                    <nav
                        :aria-label="t('admin.nav.label')"
                        class="flex flex-1 flex-col gap-1 overflow-y-auto px-2 py-3"
                    >
                        <NuxtLink
                            v-for="entry in entries"
                            :key="entry.id"
                            :to="entry.href"
                            :external="entry.external"
                            :class="linkClass(entry.href)"
                            :aria-current="isAdminNavActive(route.path, entry.href) ? 'page' : undefined"
                            :data-testid="`admin-menu-${entry.id}`"
                            @click="close"
                        >
                            {{ t(`admin.nav.${entry.id}`) }}
                        </NuxtLink>
                    </nav>

                    <div class="shrink-0 border-t border-accent-bg p-2">
                        <button
                            type="button"
                            class="flex h-11 w-full items-center rounded-lg px-3 text-left font-medium text-primary-text
                                transition-colors hover:bg-accent-bg/60"
                            data-testid="admin-menu-sign-out"
                            @click="signOut"
                        >
                            {{ t('admin.signOut') }}
                        </button>
                    </div>
                </div>
            </Transition>
        </Teleport>
    </div>
</template>

<script setup lang="ts">
import { useFocusTrap } from '@findadoc/web-base/composables/useFocusTrap'
import { useScrollLock } from '@findadoc/web-base/composables/useScrollLock'
import { isAdminNavActive } from '~/utils/adminAccess'

const { t } = useI18n()
const route = useRoute()
const entries = useAdminNavEntries()
const signOut = useAdminSignOut()
const isOpen = ref(false)
const panelRef = ref<HTMLElement | null>(null)
const closeButtonRef = ref<HTMLElement | null>(null)

function close() {
    isOpen.value = false
}

function linkClass(href: string): string {
    const base = 'flex h-11 items-center rounded-lg px-3 font-medium transition-colors'

    return isAdminNavActive(route.path, href)
        ? `${base} bg-primary/10 text-primary-hover`
        : `${base} text-primary-text hover:bg-accent-bg/60`
}

watch(() => route.fullPath, close)

// The panel lives on <body>, so the header hiding this button does not hide it: close it at desktop width.
let desktopQuery: MediaQueryList | undefined
onMounted(() => {
    desktopQuery = window.matchMedia('(min-width: 64rem)')
    desktopQuery.addEventListener('change', closeOnDesktop)
})
onBeforeUnmount(() => desktopQuery?.removeEventListener('change', closeOnDesktop))

function closeOnDesktop(event: MediaQueryListEvent) {
    if (event.matches) {
        close()
    }
}
useFocusTrap(panelRef, isOpen, { onEscape: close, initialFocus: closeButtonRef })
useScrollLock(isOpen)
</script>
