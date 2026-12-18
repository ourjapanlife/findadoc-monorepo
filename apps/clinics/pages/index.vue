<template>
    <div
        class="mx-auto flex w-full max-w-3xl flex-col gap-8 p-4 md:p-6"
        data-testid="clinic-dashboard-index"
    >
        <h1 class="text-2xl font-semibold text-primary-text">
            {{ t('clinicDashboard.heading') }}
        </h1>
        <p
            v-if="loading"
            class="text-primary-text-muted"
        >
            {{ t('clinicDashboard.loading') }}
        </p>
        <p
            v-else-if="loadFailed"
            class="field-error"
            role="alert"
        >
            {{ t('clinicDashboard.loadError') }}
        </p>
        <template v-else>
            <section
                v-if="entries.length > 0"
                class="flex flex-col gap-2"
            >
                <h2 class="field-label">
                    {{ t('listing.home.clinics') }}
                </h2>
                <ul class="m-0 flex list-none flex-col gap-2 p-0">
                    <li
                        v-for="entry in entries"
                        :key="entry.facilityId"
                    >
                        <NuxtLink
                            :to="dashboardPath(entry.facilityId)"
                            class="flex items-center justify-between gap-3 rounded-lg border border-accent-bg
                                bg-secondary-bg p-4 hover:border-primary"
                            :data-testid="`clinic-home-entry-${entry.facilityId}`"
                        >
                            <span class="flex flex-wrap items-center gap-2 font-medium">
                                {{ entry.name }}
                                <ClinicRequestCountBadge
                                    v-if="entry.requestedCount !== null"
                                    :count="entry.requestedCount"
                                />
                            </span>
                            <span class="flex shrink-0 items-center gap-2 text-sm text-primary-text-muted">
                                <span
                                    v-if="!entry.takesBookings"
                                    class="chip"
                                >{{ t('listing.home.listingOnly') }}</span>
                                {{ entry.role === ClinicMemberRole.Owner
                                    ? t('clinicDashboard.roles.owner')
                                    : t('clinicDashboard.roles.staff') }}
                            </span>
                        </NuxtLink>
                    </li>
                </ul>
            </section>

            <section
                v-if="home?.myProfessionalProfile"
                class="flex flex-col gap-2"
            >
                <h2 class="field-label">
                    {{ t('listing.home.profile') }}
                </h2>
                <NuxtLink
                    to="/profile"
                    class="flex items-center justify-between gap-3 rounded-lg border border-accent-bg
                        bg-secondary-bg p-4 hover:border-primary"
                    data-testid="clinic-home-profile"
                >
                    <span class="font-medium">{{ t('listing.home.profileLink') }}</span>
                    <span class="chip">{{ t(licenseStatusKey(home.myProfessionalProfile.licenseStatus)) }}</span>
                </NuxtLink>
            </section>

            <section
                v-if="openClaims.length > 0"
                class="flex flex-col gap-2"
            >
                <h2 class="field-label">
                    {{ t('listing.home.claims') }}
                </h2>
                <ul class="m-0 flex list-none flex-col gap-2 p-0">
                    <li
                        v-for="claim in openClaims"
                        :key="claim.id"
                    >
                        <NuxtLink
                            :to="`/claim/${encodeURIComponent(claim.id)}`"
                            class="flex items-center justify-between gap-3 rounded-lg border border-accent-bg
                                bg-secondary-bg p-4 hover:border-primary"
                            :data-testid="`clinic-home-claim-${claim.id}`"
                        >
                            <span class="font-medium">{{ facilityName(claim) }}</span>
                            <span
                                class="chip"
                                :class="{ 'chip-primary': claim.status === ListingClaimStatus.Pending }"
                            >{{ t(claimStatusKey(claim.status)) }}</span>
                        </NuxtLink>
                    </li>
                </ul>
            </section>

            <section
                class="card flex flex-col gap-3 p-5 shadow-card"
                data-testid="clinic-home-claim-cta"
            >
                <h2 class="text-lg font-bold text-primary-text">
                    {{ entries.length === 0 ? t('listing.home.claimHeadingFirst') : t('listing.home.claimHeading') }}
                </h2>
                <p class="m-0 text-sm text-primary-text-muted">
                    {{ t('listing.home.claimHelp') }}
                </p>
                <NuxtLink
                    to="/claim"
                    class="btn btn-primary self-start"
                    data-testid="clinic-home-claim-start"
                >
                    {{ t('listing.home.claimStart') }}
                </NuxtLink>
                <p
                    v-if="entries.length === 0"
                    class="m-0 text-sm text-primary-text-muted"
                >
                    {{ t('clinicDashboard.noClinicsHelp') }}
                </p>
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import {
    ClinicMemberRole,
    ListingClaimStatus,
    type BookingClinic,
    type ListingClaim
} from '@findadoc/graphql'
import { navigateTo, useHead } from '#imports'
import ClinicRequestCountBadge from '~/components/ClinicRequestCountBadge.vue'
import { useMyBookingClinicsStore } from '~/stores/myBookingClinicsStore'
import { claimStatusKey, licenseStatusKey } from '~/utils/listingLabels'
import { fetchListingHome, type ListingHome } from '~/utils/listingQuery'

/**
 * `/`: the clinics this account belongs to, for bookings or for the listing, its doctor profile,
 * and its claims. Loading it claims any pending clinic or doctor invite for the account's verified
 * email. A sole clinic, with nothing else to show, opens directly.
 */
const { t, locale } = useI18n()
const myBookingClinicsStore = useMyBookingClinicsStore()
const clinics = ref<BookingClinic[] | null>(null)
const home = ref<ListingHome | null>(null)
const loading = ref(true)
const loadFailed = computed(() => clinics.value === null && home.value === null)

type HomeEntry = {
    facilityId: string
    name: string
    role: ClinicMemberRole | null | undefined
    takesBookings: boolean
    requestedCount: number | null
}

/** Booking clinics first, then clinics managed for the listing only. */
const entries = computed((): HomeEntry[] => {
    const list: HomeEntry[] = (clinics.value ?? []).map(clinic => ({
        facilityId: clinic.facilityId,
        name: clinic.clinicName,
        role: clinic.role,
        takesBookings: true,
        requestedCount: clinic.requestedCount
    }))
    for (const listing of home.value?.myListings ?? []) {
        if (!list.some(entry => entry.facilityId === listing.facilityId)) {
            list.push({
                facilityId: listing.facilityId,
                name: isJapaneseLocale(locale.value) ? listing.nameJa : listing.nameEn,
                role: listing.role,
                takesBookings: false,
                requestedCount: null
            })
        }
    }
    return list
})

/** Claims still in progress, and rejected ones so the claimant sees why. */
const openClaims = computed(() => (home.value?.myListingClaims ?? []).filter(claim =>
    claim.status === ListingClaimStatus.Draft
    || claim.status === ListingClaimStatus.Pending
    || claim.status === ListingClaimStatus.Rejected))

function facilityName(claim: ListingClaim): string {
    return isJapaneseLocale(locale.value) ? claim.facilityNameJa : claim.facilityNameEn
}

function dashboardPath(facilityId: string): string {
    return `/${encodeURIComponent(facilityId)}`
}

async function load(): Promise<void> {
    loading.value = true
    // The listing call claims doctor and listing invites, so it runs alongside the booking one.
    const [bookingClinics, listingHome] = await Promise.all([myBookingClinicsStore.refresh(), fetchListingHome()])
    clinics.value = bookingClinics
    home.value = listingHome
    loading.value = false
    const onlyEntry = entries.value.length === 1 ? entries.value[0] : undefined
    if (onlyEntry !== undefined && openClaims.value.length === 0 && !home.value?.myProfessionalProfile) {
        await navigateTo(dashboardPath(onlyEntry.facilityId), { replace: true })
    }
}

void load()

useHead(() => ({ title: t('clinicDashboard.heading') }))
</script>
