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
            <div class="px-6 landscape:px-12">
                <div class="page-container flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
                    <img
                        v-if="branding !== null && logoUrl !== null"
                        :src="logoUrl"
                        :alt="branding.displayName"
                        class="h-10 w-auto max-w-56 object-contain"
                        data-testid="clinic-branded-logo"
                    >
                    <p
                        v-else-if="branding !== null"
                        class="min-w-0 text-lg/tight font-semibold text-primary"
                        data-testid="clinic-branded-wordmark"
                    >
                        {{ clinicWordmark(branding, String(locale)) }}
                    </p>
                    <NuxtLink
                        v-else
                        to="/"
                        class="text-lg/tight font-semibold text-primary"
                        data-testid="clinics-app-name"
                    >
                        {{ t('clinicsApp.name') }}
                    </NuxtLink>
                    <div class="flex flex-wrap items-center gap-2">
                        <ClinicsLocalePicker />
                        <NuxtLink
                            v-if="canSwitchClinic"
                            to="/"
                            class="btn btn-secondary"
                            data-testid="clinic-branded-switch-clinic"
                        >
                            {{ t('clinicDashboard.switchClinic') }}
                        </NuxtLink>
                        <button
                            type="button"
                            class="btn btn-secondary"
                            data-testid="clinic-branded-sign-out"
                            @click="signOut"
                        >
                            {{ t('clinicsApp.signOut') }}
                        </button>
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
 * Every page: the open clinic's logo or wordmark and colour, or Find a Doc for Clinics on the
 * clinic picker. Sign-out is always here. Switch clinic shows on a clinic's page unless the account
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
