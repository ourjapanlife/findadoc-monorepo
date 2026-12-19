<template>
    <header
        class="sticky top-0 z-30 w-full shrink-0 border-b border-accent-bg bg-primary-bg/90 backdrop-blur-md"
        :data-testid="testid"
    >
        <div class="px-4 md:px-6">
            <div
                class="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2
                    py-2"
            >
                <NuxtLink
                    to="/"
                    :data-testid="brandTestid"
                    :aria-current="route.path === '/' ? 'page' : undefined"
                    class="group flex shrink-0 items-center gap-2 rounded-lg"
                >
                    <FindadocLogo
                        class="size-9 shrink-0 fill-primary transition-colors group-hover:fill-primary-hover"
                    />
                    <span class="sr-only">{{ appName }}</span>
                    <span
                        aria-hidden="true"
                        class="hidden text-base leading-none font-semibold text-primary transition-colors
                            group-hover:text-primary-hover sm:inline"
                    >
                        {{ t('common.siteName') }}
                    </span>
                    <span
                        aria-hidden="true"
                        class="rounded-md bg-primary/10 px-2 py-1 text-xs leading-none font-semibold text-primary-hover"
                    >
                        {{ badge }}
                    </span>
                </NuxtLink>
                <slot />
                <div class="flex shrink-0 items-center gap-2 sm:order-last">
                    <slot name="actions" />
                </div>
            </div>
        </div>
    </header>
</template>

<script setup lang="ts">
/**
 * The signed-in apps' header: Find a Doc's mark, the site name, and the app's badge on the left, and
 * the app's actions on the right, so admin and clinics look the same. The default slot sits between
 * them; the actions slot comes last on a wide screen.
 */
withDefaults(defineProps<{
    appName: string
    badge: string
    testid?: string
    brandTestid?: string
}>(), {
    testid: undefined,
    brandTestid: undefined
})

const { t } = useI18n()
const route = useRoute()
</script>
