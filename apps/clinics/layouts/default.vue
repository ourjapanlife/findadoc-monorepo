<template>
    <div
        class="flex min-h-dvh w-full flex-col bg-primary-bg font-sans text-primary-text"
        :class="{ 'clinic-theme': themeStyle !== undefined }"
        :style="themeStyle"
    >
        <a
            :href="`#${MAIN_CONTENT_ID}`"
            class="sr-only focus:not-sr-only"
        >{{ t('common.skipToContent') }}</a>
        <header
            data-testid="clinics-header"
            class="sticky top-0 z-30 w-full border-b border-accent-bg bg-primary-bg/90 backdrop-blur-md"
        >
            <!-- As wide as a clinic's dashboard ([facilityId].vue), so the two line up. -->
            <div class="px-4 md:px-6">
                <div
                    class="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2
                        py-2"
                >
                    <NuxtLink
                        to="/"
                        data-testid="clinics-app-name"
                        :aria-current="route.path === '/' ? 'page' : undefined"
                        class="group flex shrink-0 items-center gap-2 rounded-lg"
                    >
                        <FindadocLogo
                            class="size-9 shrink-0 fill-primary transition-colors group-hover:fill-primary-hover"
                        />
                        <span class="sr-only">{{ t('clinicsApp.name') }}</span>
                        <span
                            aria-hidden="true"
                            class="hidden text-base leading-none font-semibold text-primary transition-colors
                                group-hover:text-primary-hover sm:inline"
                        >
                            {{ t('common.siteName') }}
                        </span>
                        <span
                            aria-hidden="true"
                            class="rounded-md bg-primary/10 px-2 py-1 text-xs leading-none font-semibold
                                text-primary-hover"
                        >
                            {{ t('clinicsApp.badge') }}
                        </span>
                    </NuxtLink>
                    <div class="flex shrink-0 items-center gap-2 sm:order-last">
                        <ClinicsLocalePicker />
                        <NuxtLink
                            v-if="canSwitchClinic"
                            to="/"
                            class="btn btn-ghost btn-sm gap-2 px-2.5 sm:px-4"
                            data-testid="clinic-branded-switch-clinic"
                        >
                            <!-- An icon on a phone, where the header has room for little else. -->
                            <svg
                                class="size-5 stroke-current sm:hidden"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke-width="2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />
                            </svg>
                            <span class="sr-only sm:not-sr-only">{{ t('clinicDashboard.switchClinic') }}</span>
                        </NuxtLink>
                        <button
                            type="button"
                            class="btn btn-secondary btn-sm gap-2 px-2.5 sm:px-4"
                            data-testid="clinic-branded-sign-out"
                            @click="signOut"
                        >
                            <svg
                                class="size-5 stroke-current sm:hidden"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke-width="2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                            </svg>
                            <span class="sr-only sm:not-sr-only">{{ t('clinicsApp.signOut') }}</span>
                        </button>
                    </div>
                    <!--
                        The open clinic beside Find a Doc. On a phone only its logo shows, on a row of its own:
                        the page's heading already names the clinic.
                    -->
                    <div
                        v-if="branding !== null"
                        class="min-w-0 basis-full items-center gap-3 sm:flex sm:flex-1 sm:basis-auto"
                        :class="logoUrl !== null ? 'flex' : 'hidden'"
                    >
                        <span
                            aria-hidden="true"
                            class="hidden h-8 w-px shrink-0 bg-accent-bg sm:block"
                        />
                        <img
                            v-if="logoUrl !== null"
                            :src="logoUrl"
                            :alt="branding.displayName"
                            class="h-9 w-auto max-w-48 object-contain"
                            data-testid="clinic-branded-logo"
                        >
                        <p
                            v-else
                            class="min-w-0 truncate text-base/tight font-semibold text-primary-text"
                            data-testid="clinic-branded-wordmark"
                        >
                            {{ clinicWordmark(branding, String(locale)) }}
                        </p>
                    </div>
                </div>
            </div>
        </header>
        <main
            :id="MAIN_CONTENT_ID"
            tabindex="-1"
            class="flex-1 focus:outline-none"
        >
            <slot />
        </main>
    </div>
</template>

<script setup lang="ts">
import { clinicWordmark } from '@findadoc/web-base/utils/booking/clinicBranding'
import { clinicThemeVars } from '@findadoc/web-base/utils/clinicTheme'
import { useClinicBrandingState } from '~/composables/useClinicBranding'
import { useMyBookingClinicsStore } from '~/stores/myBookingClinicsStore'
import { clinicLogoUrl } from '~/utils/clinicLogo'
import { MAIN_CONTENT_ID } from '~/utils/mainContent'

/**
 * Every page: Find a Doc's mark with the Clinics badge, and the open clinic's logo or wordmark
 * and colour beside it. Sign-out is always here. Switch clinic shows on a clinic's page unless the account
 * belongs to that one clinic only; while the list is unknown the link stays, and the picker loads it.
 */
const { t, locale } = useI18n()
const route = useRoute()
const myBookingClinicsStore = useMyBookingClinicsStore()
const brandingState = useClinicBrandingState()
const signOut = useClinicsSignOut()

const branding = computed(() => brandingState.value?.branding ?? null)
const logoUrl = computed(() => branding.value === null ? null : clinicLogoUrl(branding.value))
const themeStyle = computed(() => clinicThemeVars(branding.value?.primary))
const canSwitchClinic = computed(() => route.path !== '/'
  && (myBookingClinicsStore.clinics === null || myBookingClinicsStore.clinics.length > 1))
</script>
