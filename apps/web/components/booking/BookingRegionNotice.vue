<template>
    <div
        data-testid="clinic-booking-region-notice"
        class="card flex flex-col gap-4 p-6"
    >
        <h2 class="text-lg font-semibold">
            {{ t('bookingPage.regionNotice.heading') }}
        </h2>
        <p
            class="text-primary-text-muted"
            data-testid="clinic-booking-region-body"
        >
            {{ hasContact
                ? t('bookingPage.regionNotice.body', { clinic: clinicName })
                : t('bookingPage.regionNotice.bodyNoContact') }}
        </p>

        <dl
            v-if="hasContact"
            class="flex flex-col gap-2 text-sm"
            data-testid="clinic-booking-region-contact"
        >
            <div
                v-if="phone"
                class="flex flex-wrap gap-x-2"
            >
                <dt class="font-medium">
                    {{ t('bookingPage.regionNotice.phone') }}
                </dt>
                <dd>
                    <a
                        v-if="phoneHref"
                        :href="`tel:${phoneHref}`"
                        class="text-primary underline"
                    >{{ phone }}</a>
                    <template v-else>
                        {{ phone }}
                    </template>
                </dd>
            </div>
            <div
                v-if="email"
                class="flex flex-wrap gap-x-2"
            >
                <dt class="font-medium">
                    {{ t('bookingPage.regionNotice.email') }}
                </dt>
                <dd>
                    <a
                        :href="`mailto:${email}`"
                        class="break-all text-primary underline"
                    >{{ email }}</a>
                </dd>
            </div>
            <div
                v-if="websiteHref"
                class="flex flex-wrap gap-x-2"
            >
                <dt class="font-medium">
                    {{ t('bookingPage.regionNotice.website') }}
                </dt>
                <dd>
                    <a
                        :href="websiteHref"
                        class="break-all text-primary underline"
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="clinic-booking-region-website"
                    >{{ websiteLabel }}<span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span></a>
                </dd>
            </div>
        </dl>

        <NuxtLink
            v-if="clinicPath"
            :to="clinicPath"
            class="btn btn-secondary self-start"
            data-testid="clinic-booking-region-clinic-link"
        >
            {{ t('bookingPage.regionNotice.clinicLink', { clinic: clinicName }) }}
        </NuxtLink>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { BookingForm } from '@findadoc/graphql'
import { isValidWebsite } from '@findadoc/utils'
import { fetchClinicById } from '~/utils/clinicFacility'
import { clinicLandingPath } from '~/utils/clinicLanding'
import { facilityPath } from '@findadoc/web-base/utils/clinicPath'
import { localizedPath } from '@findadoc/web-base/utils/localePath'
import {
    facilityEmail,
    facilityPhone,
    facilityPhoneHref,
    type FacilitySearchResult
} from '@findadoc/web-base/utils/searchDirectory'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import { patientClinicName } from '@findadoc/web-base/utils/booking/clinicBranding'

/**
 * Shown on the Book page instead of the form when the API says booking is not
 * available here: booking is offered only to people in Japan. The clinic's
 * page and its own contact details stay open to everyone.
 */
const props = defineProps<{
    form: Pick<BookingForm, 'clinicName' | 'clinicNameJa' | 'facilityId' | 'clinicSiteSlug'>
}>()

const { t, locale } = useI18n()
const clinicName = computed(() => patientClinicName(props.form, String(locale.value)))
const facility = ref<FacilitySearchResult | null>(null)

// Stored as E.164: national form on Japanese pages, +81 elsewhere; the link is always E.164.
const phone = computed(() => facility.value ? facilityPhone(facility.value, isJapaneseLocale(String(locale.value))) : '')
const phoneHref = computed(() => facility.value ? facilityPhoneHref(facility.value) : '')
const email = computed(() => facility.value ? facilityEmail(facility.value) : '')
// Only an https website becomes a link. A bare host or an http address is not shown.
const websiteHref = computed(() => {
    const website = facility.value?.contact?.website?.trim() ?? ''
    return website !== '' && isValidWebsite(website) ? new URL(website).toString() : ''
})
const websiteLabel = computed(() => websiteHref.value.replace(/^https:\/\//, '').replace(/\/$/, ''))
// Without a phone, email, or website the body does not tell the visitor to contact the clinic.
const hasContact = computed(() => Boolean(phone.value || email.value || websiteHref.value))

const clinicPath = computed(() => {
    if (facility.value) {
        return localizedPath(facilityPath(facility.value), String(locale.value))
    }
    if (props.form.clinicSiteSlug) {
        return localizedPath(clinicLandingPath(props.form.clinicSiteSlug), String(locale.value))
    }
    return ''
})

onMounted(async () => {
    if (props.form.facilityId) {
        facility.value = await fetchClinicById(props.form.facilityId)
    }
})
</script>
