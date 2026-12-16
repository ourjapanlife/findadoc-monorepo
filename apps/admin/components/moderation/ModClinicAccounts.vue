<template>
    <section
        class="relative flex flex-col gap-4 p-4 md:h-full md:min-h-0 md:overflow-y-auto md:p-5"
        data-testid="mod-clinic-accounts"
    >
        <p class="max-w-2xl text-sm text-primary-text-muted">
            {{ t('modListTopbar.clinicAccountsHelp') }}
        </p>
        <ChikoLoader
            v-if="clinics === undefined"
            size="sm"
            hide-label
        />
        <p
            v-else-if="clinics === null"
            class="field-error"
            role="alert"
            data-testid="mod-clinic-accounts-error"
        >
            {{ t('modListTopbar.clinicsLoadError') }}
        </p>
        <p
            v-else-if="clinics.length === 0"
            class="text-primary-text-muted"
            data-testid="mod-clinic-accounts-empty"
        >
            {{ t('modListTopbar.noBookingClinics') }}
        </p>
        <ul
            v-else
            class="flex max-w-2xl flex-col divide-y divide-accent-bg rounded-lg border border-accent-bg"
        >
            <li
                v-for="clinic in clinics"
                :key="clinic.facilityId"
            >
                <NuxtLink
                    :to="clinicAccountPath(clinic.facilityId)"
                    class="flex items-center justify-between gap-3 px-4 py-3 font-medium text-primary-text
                    transition-colors hover:bg-accent-bg/50 hover:text-primary focus-visible:bg-accent-bg/50"
                    :data-testid="`mod-clinic-account-link-${clinic.facilityId}`"
                >
                    <span class="min-w-0 wrap-break-word">{{ clinic.clinicName }}</span>
                    <span
                        class="shrink-0 text-primary-text-muted"
                        aria-hidden="true"
                    >›</span>
                </NuxtLink>
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from '#imports'
import ChikoLoader from '@findadoc/web-base/components/common/ChikoLoader.vue'
import { fetchClinicAccounts, type ClinicAccount } from '~/utils/clinicAccounts'
import { clinicAccountPath } from '~/utils/moderationRoutes'

/** Every clinic with a booking account. Each opens its account page here in the admin app. */
const { t } = useI18n()
// undefined while the request is in flight, null when it failed.
const clinics = ref<ClinicAccount[] | null | undefined>(undefined)

onMounted(async () => {
    clinics.value = await fetchClinicAccounts()
})
</script>
