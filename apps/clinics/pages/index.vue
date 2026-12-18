<template>
    <div
        class="page-container-narrow page-section flex flex-col gap-8"
        data-testid="clinic-dashboard-index"
    >
        <div class="flex flex-col gap-2">
            <h1 class="page-title-sm">
                {{ t('clinicDashboard.heading') }}
            </h1>
            <p class="section-lead">
                {{ t('clinicDashboard.indexLead') }}
            </p>
        </div>
        <ul
            v-if="loading"
            class="flex flex-col gap-3"
            :aria-label="t('clinicDashboard.loading')"
            aria-busy="true"
        >
            <li
                v-for="row in 2"
                :key="row"
                class="skeleton h-20 rounded-xl"
            />
        </ul>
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
                class="flex flex-col gap-3"
            >
                <h2 class="eyebrow">
                    {{ t('listing.home.clinics') }}
                </h2>
                <ul class="m-0 flex list-none flex-col gap-3 p-0">
                    <li
                        v-for="entry in entries"
                        :key="entry.facilityId"
                    >
                        <NuxtLink
                            :to="dashboardPath(entry.facilityId)"
                            class="card group flex items-center justify-between gap-4 p-5 transition-colors hover:border-primary"
                            :data-testid="`clinic-home-entry-${entry.facilityId}`"
                        >
                            <span class="flex min-w-0 flex-col gap-1">
                                <span class="text-lg/snug font-semibold wrap-break-word">{{ entry.name }}</span>
                                <span class="flex flex-wrap items-center gap-2 text-sm text-primary-text-muted">
                                    {{ entry.role === ClinicMemberRole.Owner
                                        ? t('clinicDashboard.roles.owner')
                                        : t('clinicDashboard.roles.staff') }}
                                    <span
                                        v-if="!entry.takesBookings"
                                        class="chip h-6 px-2 text-xs"
                                    >{{ t('listing.home.listingOnly') }}</span>
                                </span>
                            </span>
                            <span class="flex shrink-0 items-center gap-3">
                                <ClinicRequestCountBadge
                                    v-if="entry.requestedCount !== null"
                                    :count="entry.requestedCount"
                                />
                                <svg
                                    class="size-5 shrink-0 stroke-primary-text-muted transition-colors
                                    group-hover:stroke-primary"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke-width="2"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d="m9 6 6 6-6 6" />
                                </svg>
                            </span>
                        </NuxtLink>
                    </li>
                </ul>
            </section>

            <section
                v-if="home?.myProfessionalProfile"
                class="flex flex-col gap-3"
            >
                <h2 class="eyebrow">
                    {{ t('listing.home.profile') }}
                </h2>
                <NuxtLink
                    to="/profile"
                    class="card group flex items-center justify-between gap-4 p-5 transition-colors hover:border-primary"
                    data-testid="clinic-home-profile"
                >
                    <span class="text-lg/snug font-semibold">{{ t('listing.home.profileLink') }}</span>
                    <span class="flex shrink-0 items-center gap-3">
                        <span class="chip">{{ t(licenseStatusKey(home.myProfessionalProfile.licenseStatus)) }}</span>
                        <svg
                            class="size-5 shrink-0 stroke-primary-text-muted transition-colors
                                group-hover:stroke-primary"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                        >
                            <path d="m9 6 6 6-6 6" />
                        </svg>
                    </span>
                </NuxtLink>
            </section>

            <section
                v-if="openClaims.length > 0"
                class="flex flex-col gap-3"
            >
                <h2 class="eyebrow">
                    {{ t('listing.home.claims') }}
                </h2>
                <ul class="m-0 flex list-none flex-col gap-3 p-0">
                    <li
                        v-for="claim in openClaims"
                        :key="claim.id"
                    >
                        <NuxtLink
                            :to="`/claim/${encodeURIComponent(claim.id)}`"
                            class="card group flex items-center justify-between gap-4 p-5 transition-colors hover:border-primary"
                            :data-testid="`clinic-home-claim-${claim.id}`"
                        >
                            <span class="min-w-0 text-lg/snug font-semibold wrap-break-word">{{ facilityName(claim) }}</span>
                            <span class="flex shrink-0 items-center gap-3">
                                <span
                                    class="chip"
                                    :class="{ 'chip-primary': claim.status === ListingClaimStatus.Pending }"
                                >{{ t(claimStatusKey(claim.status)) }}</span>
                                <svg
                                    class="size-5 shrink-0 stroke-primary-text-muted transition-colors
                                    group-hover:stroke-primary"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke-width="2"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    aria-hidden="true"
                                >
                                    <path d="m9 6 6 6-6 6" />
                                </svg>
                            </span>
                        </NuxtLink>
                    </li>
                </ul>
            </section>

            <section
                class="card flex flex-col gap-3 p-6 shadow-card"
                data-testid="clinic-home-claim-cta"
            >
                <h2 class="section-heading">
                    {{ entries.length === 0 ? t('listing.home.claimHeadingFirst') : t('listing.home.claimHeading') }}
                </h2>
                <p class="m-0 text-primary-text-muted">
                    {{ t('listing.home.claimHelp') }}
                </p>
                <NuxtLink
                    to="/claim"
                    class="btn btn-primary self-start"
                    data-testid="clinic-home-claim-start"
                >
                    {{ t('listing.home.claimStart') }}
                </NuxtLink>
                <template v-if="entries.length === 0">
                    <p class="m-0 text-sm text-primary-text-muted">
                        {{ t('clinicDashboard.noClinicsHelp') }}
                    </p>
                    <p
                        v-if="email !== null"
                        class="m-0 text-sm text-primary-text-muted"
                        data-testid="clinic-dashboard-signed-in-as"
                    >
                        <i18n-t
                            keypath="clinicDashboard.signedInAs"
                            scope="global"
                        >
                            <template #email>
                                <strong class="font-semibold break-all text-primary-text">{{ email }}</strong>
                            </template>
                        </i18n-t>
                    </p>
                </template>
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuth0 } from '@auth0/auth0-vue'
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
const testToken = useTestAccessToken()
const auth0 = useAuth0()
// The address Find a Doc invites. Testing mode has no Auth0 profile, so it shows none.
const email = computed(() => testToken === null ? auth0.user.value?.email ?? null : null)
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
