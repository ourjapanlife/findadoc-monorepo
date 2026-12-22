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
        <AppHeader
            :app-name="t('clinicsApp.name')"
            :badge="t('clinicsApp.badge')"
            testid="clinics-header"
            brand-testid="clinics-app-name"
        >
            <!--
                The open clinic beside Find a Doc. On a phone only its logo shows, on a row of its own:
                the page's heading already names the clinic.
            -->
            <div
                v-if="branding !== null"
                class="order-last min-w-0 basis-full items-center gap-3 sm:order-0 sm:flex sm:flex-1 sm:basis-auto"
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
            <template #actions>
                <ClinicsLocalePicker />
                <AppHeaderButton
                    v-if="canSwitchClinic"
                    to="/"
                    icon="switch"
                    :label="t('clinicDashboard.switchClinic')"
                    data-testid="clinic-branded-switch-clinic"
                />
                <AppHeaderButton
                    icon="signOut"
                    :label="t('clinicsApp.signOut')"
                    data-testid="clinic-branded-sign-out"
                    @click="signOut"
                />
            </template>
        </AppHeader>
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
 * Every page: the shared app header with the Clinics badge, and the open clinic's logo or wordmark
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
