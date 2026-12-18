<template>
    <div
        class="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-6"
        data-testid="clinic-dashboard"
    >
        <p
            v-if="loading"
            class="text-primary-text-muted"
        >
            {{ t('clinicDashboard.loading') }}
        </p>
        <div
            v-else-if="tabs.length === 0"
            class="flex flex-col gap-2"
            data-testid="clinic-dashboard-no-access"
        >
            <h1 class="text-2xl font-semibold">
                {{ t('clinicDashboard.noAccessHeading') }}
            </h1>
            <p class="text-primary-text-muted">
                {{ t('clinicDashboard.noClinicsHelp') }}
            </p>
        </div>
        <template v-else>
            <header class="flex flex-col gap-1">
                <p class="eyebrow">
                    {{ t('clinicDashboard.heading') }}
                </p>
                <h1 class="page-title-sm">
                    {{ clinicName }}
                </h1>
            </header>

            <nav
                class="flex flex-wrap gap-2 border-b border-accent-bg"
                :aria-label="t('clinicDashboard.heading')"
            >
                <NuxtLink
                    v-for="item in tabs"
                    :key="item.id"
                    :to="{ query: { tab: item.id } }"
                    class="-mb-px border-b-2 px-4 py-2.5 font-semibold transition-colors"
                    :class="tab === item.id && !openBookingId
                        ? 'border-primary text-primary'
                        : 'border-transparent text-primary-text-muted hover:border-accent-bg hover:text-primary'"
                    :aria-current="tab === item.id && !openBookingId ? 'page' : undefined"
                    :data-testid="`clinic-dashboard-tab-${item.id}`"
                >
                    {{ item.label }}
                </NuxtLink>
            </nav>

            <BookingSubmissionDetail
                v-if="openBookingId"
                :booking-id="openBookingId"
                :back-to="{ query: { tab } }"
            />
            <ClinicBookingRequests
                v-else-if="tab === 'requests' && clinic !== null && isClinicMember(clinic)"
                :facility-id="facilityId"
                :takes-payment="clinic.takesPayment"
                @open-booking="openBooking"
            />
            <div
                v-else-if="tab === 'calendar' && clinic !== null && isClinicMember(clinic)"
                class="md:h-[75vh] md:min-h-128"
            >
                <ClinicAvailabilityCalendar
                    :facility-id="facilityId"
                    @open-booking="openBooking"
                />
            </div>
            <ClinicExportPanel
                v-else-if="tab === 'export' && clinic !== null && isClinicMember(clinic)"
                :facility-id="facilityId"
            />
            <ClinicListingPanel
                v-else-if="tab === 'listing' && listing !== null"
                :listing="listing"
                @changed="reloadListing"
            />
            <ClinicDoctorsPanel
                v-else-if="tab === 'doctors' && listing !== null && isClinicOwner(listing)"
                :listing="listing"
                @changed="reloadListing"
            />
            <ClinicSettingsPanel
                v-else-if="tab === 'settings' && clinic !== null && isClinicOwner(clinic)"
                :facility-id="facilityId"
            />
            <ClinicTeamPanel
                v-else-if="tab === 'team' && clinic !== null && isClinicOwner(clinic)"
                :facility-id="facilityId"
            />
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import type { BookingClinic, ManagedListing } from '@findadoc/graphql'
import { navigateTo, useHead, useRoute } from '#imports'
import { useClinicBranding } from '~/composables/useClinicBranding'
import {
    clinicDashboardTabs,
    isClinicMember,
    isClinicOwner,
    selectedClinicDashboardTab,
    type ClinicDashboardTab
} from '~/utils/clinicDashboardTabs'
import { fetchManagedListing } from '~/utils/listingQuery'
import { fetchBookingClinic } from '~/utils/staffQuery'

/**
 * `/{facilityId}`: one clinic's booking requests, calendar, export, and, for its owners, settings
 * and team. A clinic whose listing the user manages also gets Listing, and for its owner Doctors,
 * with or without bookings (apps/server/docs/listing-claims.md). An admin who is not a member gets
 * the no-access message: admins set up clinic accounts in the admin app. A clinic with a clinic page
 * puts its logo or wordmark and colour on the header.
 */
const { t, locale } = useI18n()
const route = useRoute()
const clinicBranding = useClinicBranding()
const facilityId = computed(() => String(route.params.facilityId ?? ''))
const clinic = ref<BookingClinic | null>(null)
const listing = ref<ManagedListing | null>(null)
const loading = ref(true)

const tabIds = computed(() => clinicDashboardTabs(clinic.value, listing.value))
const clinicName = computed(() => clinic.value?.clinicName
  ?? (isJapaneseLocale(locale.value) ? listing.value?.nameJa : listing.value?.nameEn)
  ?? '')
const tab = computed(() => selectedClinicDashboardTab(route.query.tab, tabIds.value))
const bookingId = computed(() => typeof route.query.booking === 'string' ? route.query.booking : '')
const openBookingId = computed(() =>
    clinic.value !== null && isClinicMember(clinic.value) ? bookingId.value : '')

const tabLabels = computed((): Record<ClinicDashboardTab, string> => ({
    requests: t('clinicDashboard.tabs.requests'),
    calendar: t('clinicDashboard.tabs.calendar'),
    export: t('clinicDashboard.tabs.export'),
    listing: t('clinicDashboard.tabs.listing'),
    doctors: t('clinicDashboard.tabs.doctors'),
    settings: t('clinicDashboard.tabs.settings'),
    team: t('clinicDashboard.tabs.team')
}))
const tabs = computed(() => tabIds.value.map(id => ({ id, label: tabLabels.value[id] })))

function openBooking(id: string): void {
    void navigateTo({ query: { tab: tab.value, booking: id } })
}

async function load(): Promise<void> {
    loading.value = true
    if (facilityId.value === '') {
        clinic.value = null
        listing.value = null
    } else {
        const [bookingClinic, managed] = await Promise.all([
            fetchBookingClinic(facilityId.value),
            fetchManagedListing(facilityId.value)
        ])
        clinic.value = bookingClinic
        listing.value = managed
    }
    loading.value = false
}

async function reloadListing(): Promise<void> {
    listing.value = await fetchManagedListing(facilityId.value)
}

watch(facilityId, () => {
    void load()
}, { immediate: true })

watchEffect(() => {
    const branding = clinic.value?.branding
    if (branding === null || branding === undefined) {
        clinicBranding.clear()
        return
    }
    clinicBranding.show(branding)
})

useHead(() => ({ title: clinicName.value === '' ? t('clinicDashboard.heading') : clinicName.value }))
</script>
