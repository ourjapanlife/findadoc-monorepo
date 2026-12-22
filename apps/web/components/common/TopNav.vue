<template>
    <header
        data-testid="top-nav"
        class="sticky top-0 z-30 w-full border-b border-accent-bg bg-primary-bg/90 backdrop-blur-md print:hidden"
    >
        <div class="px-6 landscape:px-12">
            <div class="page-container flex h-16 items-center justify-between gap-4">
                <!-- Brand -->
                <NuxtLink
                    :to="linkTo('/')"
                    :aria-label="t('common.siteName')"
                    data-testid="site-logo"
                    :aria-current="isActive('/') ? 'page' : undefined"
                    class="group flex shrink-0 items-center gap-2 rounded-lg"
                >
                    <SVGSiteLogo
                        role="img"
                        :aria-label="t('common.siteName')"
                        class="size-9 shrink-0 fill-primary transition-colors group-hover:fill-primary-hover"
                    />
                    <span
                        aria-hidden="true"
                        class="text-base leading-none font-semibold text-primary
                           transition-colors group-hover:text-primary-hover"
                    >
                        {{ t('common.siteName') }}
                    </span>
                </NuxtLink>

                <!--
                    Primary navigation (landscape, from xl). The header row is the 1024px page width, and
                    Portuguese, French, and Russian need nearly all of it, so narrower windows use the hamburger.
                -->
                <nav
                    id="desktop-menu-items"
                    data-testid="top-nav-desktop-links"
                    :aria-label="t('common.menu')"
                    class="hidden min-w-0 items-center gap-1 landscape:xl:flex"
                >
                    <NuxtLink
                        v-for="item in navItems"
                        :key="item.to"
                        :to="linkTo(item.to)"
                        :data-testid="item.testId"
                        :class="navLinkClass(item.to)"
                        :aria-current="isActive(item.to) ? 'page' : undefined"
                    >
                        {{ item.label }}
                    </NuxtLink>
                </nav>

                <div class="flex items-center gap-2">
                    <LocaleSelector class="hidden landscape:xl:block" />
                    <HamburgerMenu class="landscape:xl:hidden" />
                </div>
            </div>
        </div>
    </header>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import HamburgerMenu from './HamburgerMenu.vue'
import SVGSiteLogo from '~/assets/icons/site-logo.svg'
import { INSURANCE_GUIDE_PATH } from '@findadoc/web-base/utils/japaneseInsurance'
import { routeMatchesPath } from '@findadoc/web-base/utils/localePath'

const { t } = useI18n()
const route = useRoute()
const { linkTo } = useLocaleLink()

// No Home link: the logo is the home link, and the header row has no room to spare in
// Portuguese or Russian. The hamburger keeps Home.
const navItems = computed(() => [
    { to: '/search', label: t('topNav.search') },
    { to: '/about', label: t('topNav.about') },
    { to: '/submit', label: t('topNav.submit') },
    {
        to: INSURANCE_GUIDE_PATH,
        label: t('topNav.insurance'),
        testId: 'top-nav-insurance-link'
    }
])

function isActive(path: string): boolean {
    return routeMatchesPath(route.path, path)
}

function navLinkClass(path: string): string {
    // whitespace-nowrap: German and Portuguese labels wrap inside the fixed-height link without it.
    const base = 'inline-flex h-10 items-center whitespace-nowrap rounded-lg px-3 font-medium transition-colors'

    return isActive(path)
        ? `${base} bg-primary/10 text-primary-hover`
        : `${base} text-primary-text-muted hover:bg-accent-bg/60 hover:text-primary-text`
}
</script>
