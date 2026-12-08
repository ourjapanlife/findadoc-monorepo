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
                    @click="handleHomeClick"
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

                    <!-- Signed-in menu -->
                    <div
                        v-if="hasMounted && authStore.isLoggedIn"
                        v-close-on-outside-click="{
                            onOutside: closeProfileMenu,
                            when: () => profileMenuIsOpen,
                        }"
                        class="relative ml-1 min-w-0"
                    >
                        <button
                            type="button"
                            data-testid="topnav-profile-section"
                            :aria-expanded="profileMenuIsOpen"
                            aria-controls="topnav-profile-menu"
                            class="inline-flex h-10 max-w-full items-center gap-2 rounded-lg px-3 font-medium
                               text-primary-text transition-colors hover:bg-accent-bg/60"
                            @click="toggleProfileMenu"
                        >
                            <img
                                v-if="authStore.userProfileImage"
                                :src="authStore.userProfileImage"
                                alt=""
                                class="size-7 shrink-0 rounded-full object-cover"
                            >
                            <SVGUserIcon
                                v-else
                                class="size-6 shrink-0 text-user-icon"
                                aria-hidden="true"
                            />
                            <!-- The name gives up its width first, so a long user id never pushes the header wider. -->
                            <span class="max-w-40 min-w-0 truncate">{{ profileMenuLabel }}</span>
                            <ClinicRequestCountBadge :count="myBookingClinicsStore.requestedCount" />
                            <SVGAccordionArrow
                                class="size-4 shrink-0 fill-primary-text transition-transform"
                                :class="profileMenuIsOpen ? 'rotate-180' : ''"
                                aria-hidden="true"
                            />
                        </button>

                        <div
                            v-if="profileMenuIsOpen"
                            id="topnav-profile-menu"
                            role="group"
                            :aria-label="t('topNav.myPage')"
                            class="card absolute right-0 mt-2 min-w-56 p-2 shadow-raised"
                        >
                            <NuxtLink
                                :to="linkTo('/my-page')"
                                data-testid="top-nav-mod-link"
                                class="flex h-11 items-center gap-2 rounded-lg px-3 text-primary-text
                                   transition-colors hover:bg-primary/10"
                                @click="closeProfileMenu"
                            >
                                <SVGUserIcon
                                    class="size-5 text-user-icon"
                                    aria-hidden="true"
                                />
                                {{ t('topNav.myPage') }}
                            </NuxtLink>
                            <NuxtLink
                                v-if="myBookingClinicsStore.hasClinics"
                                :to="localizedPath('/clinic-dashboard', localeCodeFromPath(route.path))"
                                data-testid="top-nav-clinic-dashboard-link"
                                class="flex h-11 items-center gap-2 rounded-lg px-3 text-primary-text
                                   transition-colors hover:bg-primary/10"
                                @click="closeProfileMenu"
                            >
                                <SVGFacilityIcon
                                    class="size-5 text-user-icon"
                                    aria-hidden="true"
                                />
                                <span class="flex-1">{{ t('clinicDashboard.heading') }}</span>
                                <ClinicRequestCountBadge :count="myBookingClinicsStore.requestedCount" />
                            </NuxtLink>
                            <button
                                type="button"
                                class="flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-primary-text
                                   transition-colors hover:bg-primary/10"
                                @click="logout"
                            >
                                <SVGSignOutIcon
                                    class="size-5 fill-current"
                                    aria-hidden="true"
                                />
                                {{ t('topNav.logout') }}
                            </button>
                        </div>
                    </div>

                    <NuxtLink
                        v-else-if="hasMounted && !authStore.isLoadingAuth"
                        :to="loginRoute"
                        data-testid="topnav-login"
                        :class="navLinkClass('/login')"
                    >
                        {{ t('topNav.login') }}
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
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { useHasMounted } from '~/composables/useHasMounted'
import HamburgerMenu from './HamburgerMenu.vue'
import ClinicRequestCountBadge from '~/components/booking/ClinicRequestCountBadge.vue'
import SVGSiteLogo from '~/assets/icons/site-logo.svg'
import SVGAccordionArrow from '~/assets/icons/accordion-arrow.svg'
import SVGUserIcon from '~/assets/icons/user-icon.svg'
import SVGSignOutIcon from '~/assets/icons/sign-out-icon.svg'
import SVGFacilityIcon from '~/assets/icons/hospital-facility-icon.svg'
import { useAuthStore } from '~/stores/authStore'
import { useModalStore } from '~/stores/modalStore'
import { useMyBookingClinicsStore } from '~/stores/myBookingClinicsStore'
import { useModerationScreenStore } from '~/stores/moderationScreenStore'
import { useModerationSubmissionUnsavedStore } from '~/stores/moderationSubmissionUnsavedStore'
import { vCloseOnOutsideClick } from '@findadoc/web-base/composables/closeOnOutsideClick'
import { buildLoginRoute, resolveAuthReturnPath } from '~/utils/auth0Config'
import { INSURANCE_GUIDE_PATH } from '~/utils/japaneseInsurance'
import { localeCodeFromPath, localizedPath, routeMatchesPath } from '~/utils/localePath'
import { isMyPageFormRoute, leaveToAppHome } from '~/utils/moderationUtils'

const { t } = useI18n()
const toast = useAppToast()
const router = useRouter()
const route = useRoute()
const { linkTo } = useLocaleLink()

const authStore = useAuthStore()
// Auth state exists only in the browser; the prerendered HTML has neither the menu nor Login.
const hasMounted = useHasMounted()
const moderationScreenStore = useModerationScreenStore()
const moderationSubmissionUnsavedStore = useModerationSubmissionUnsavedStore()
const modalStore = useModalStore()
const myBookingClinicsStore = useMyBookingClinicsStore()

const profileMenuIsOpen = ref(false)
const profileMenuLabel = computed(() => authStore.userId || t('topNav.myPage'))

const loginRoute = computed(() => buildLoginRoute(
    routeMatchesPath(route.path, '/login') ? resolveAuthReturnPath(route.fullPath) : route.fullPath
))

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

function toggleProfileMenu() {
    profileMenuIsOpen.value = !profileMenuIsOpen.value
}

function closeProfileMenu() {
    profileMenuIsOpen.value = false
}

/**
 * Leaving a half-edited moderation form goes through the unsaved-changes guard rather
 * than straight to the homepage.
 */
function handleHomeClick(event: MouseEvent) {
    if (!isMyPageFormRoute(route.path)) {
        return
    }

    event.preventDefault()
    moderationSubmissionUnsavedStore.runLeaveOr(() =>
        leaveToAppHome(router, moderationScreenStore, modalStore))
}

async function logout() {
    closeProfileMenu()

    try {
        await authStore.logout()
        toast.success(t('topNav.logoutToast'))
        router.push(localizedPath('/', localeCodeFromPath(route.path)))
    } catch (error: unknown) {
        const message = error instanceof Error && error.message
            ? error.message
            : t('serverErrorMessages.genericErrorMessage')
        toast.error(message)
    }
}
</script>
