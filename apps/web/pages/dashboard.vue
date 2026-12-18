<script setup lang="ts">
import { createError, definePageMeta, navigateTo } from '#imports'
import { useClinicLandingMode, useRequestHost } from '~/composables/useClinicLanding'
import { fetchBookingForm } from '~/utils/booking/formQuery'
import { findadocClinicDashboardUrl } from '~/utils/booking/paths'
import { clinicLandingHostSlug } from '~/utils/clinicLanding'

/**
 * `{slug}.findadoc.jp/dashboard` sends staff to that clinic in Find a Doc for Clinics
 * (clinics.findadoc.jp/{facilityId}). Auth0 keeps its session per origin, so the dashboard lives
 * on one host. On the main site it opens the clinic picker there.
 */
definePageMeta({
    ssr: false
})

const mode = useClinicLandingMode()
const { host, hostname } = useRequestHost()
const slug = clinicLandingHostSlug(hostname)

if (mode === 'off' || slug === undefined) {
    await navigateTo(findadocClinicDashboardUrl(null, host), { replace: true, external: true })
} else {
    const loaded = await fetchBookingForm(slug)
    if (loaded === null || loaded.facilityId === null || loaded.facilityId === undefined) {
        throw createError({ statusCode: 404, statusMessage: 'Page not found' })
    }
    await navigateTo(findadocClinicDashboardUrl(loaded.facilityId, host), { replace: true, external: true })
}
</script>

<template>
    <div />
</template>
