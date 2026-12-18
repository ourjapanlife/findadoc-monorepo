<template>
    <div
        class="page-container-narrow page-section flex flex-col gap-6"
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
            v-else-if="clinics === null"
            class="field-error"
            role="alert"
        >
            {{ t('clinicDashboard.loadError') }}
        </p>
        <section
            v-else-if="clinics.length === 0"
            class="card flex flex-col gap-3 p-6"
            data-testid="clinic-dashboard-no-clinics"
        >
            <h2 class="section-heading">
                {{ t('clinicDashboard.noClinics') }}
            </h2>
            <p class="text-primary-text-muted">
                {{ t('clinicDashboard.noClinicsHelp') }}
            </p>
            <p
                v-if="email !== null"
                class="text-sm text-primary-text-muted"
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
        </section>
        <ul
            v-else
            class="flex flex-col gap-3"
        >
            <li
                v-for="clinic in clinics"
                :key="clinic.facilityId"
            >
                <NuxtLink
                    :to="dashboardPath(clinic.facilityId)"
                    class="card group flex items-center justify-between gap-4 p-5 transition-colors
                        hover:border-primary"
                >
                    <span class="flex min-w-0 flex-col gap-1">
                        <span class="text-lg/snug font-semibold wrap-break-word">{{ clinic.clinicName }}</span>
                        <span class="text-sm text-primary-text-muted">
                            {{ clinic.role === ClinicMemberRole.Owner
                                ? t('clinicDashboard.roles.owner')
                                : t('clinicDashboard.roles.staff') }}
                        </span>
                    </span>
                    <span class="flex shrink-0 items-center gap-3">
                        <ClinicRequestCountBadge :count="clinic.requestedCount" />
                        <svg
                            class="size-5 stroke-primary-text-muted transition-colors group-hover:stroke-primary"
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
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ClinicMemberRole, type BookingClinic } from '@findadoc/graphql'
import { useAuth0 } from '@auth0/auth0-vue'
import { navigateTo, useHead } from '#imports'
import ClinicRequestCountBadge from '~/components/ClinicRequestCountBadge.vue'
import { useMyBookingClinicsStore } from '~/stores/myBookingClinicsStore'

/**
 * `/`: the clinics this account belongs to. Loading it claims any pending invite for the
 * account's verified email. One clinic opens directly.
 */
const { t } = useI18n()
const myBookingClinicsStore = useMyBookingClinicsStore()
const clinics = ref<BookingClinic[] | null>(null)
const testToken = useTestAccessToken()
const auth0 = useAuth0()
// The address Find a Doc invites. Testing mode has no Auth0 profile, so it shows none.
const email = computed(() => testToken === null ? auth0.user.value?.email ?? null : null)
const loading = ref(true)

function dashboardPath(facilityId: string): string {
    return `/${encodeURIComponent(facilityId)}`
}

async function load(): Promise<void> {
    loading.value = true
    clinics.value = await myBookingClinicsStore.refresh()
    loading.value = false
    if (clinics.value?.length === 1) {
        await navigateTo(dashboardPath(clinics.value[0]!.facilityId), { replace: true })
    }
}

void load()

useHead(() => ({ title: t('clinicDashboard.heading') }))
</script>
