<template>
    <div
        class="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 md:p-6"
        data-testid="patient-booking-manage"
    >
        <h1 class="text-2xl font-semibold text-primary-text">
            {{ t('patientBooking.heading') }}
        </h1>
        <p
            v-if="loading"
            class="text-primary-text-muted"
            role="status"
            data-testid="patient-booking-loading"
        >
            {{ t('clinicDashboard.loading') }}
        </p>
        <div
            v-else-if="booking === null && (unavailable || rateLimited)"
            class="flex flex-col items-start gap-3"
        >
            <p
                class="field-error"
                role="alert"
                data-testid="patient-booking-unavailable"
            >
                {{ rateLimited
                    ? t('patientBooking.tooManyRequests')
                    : t('patientBooking.unavailable', { site: t('common.siteName') }) }}
            </p>
            <button
                type="button"
                class="btn btn-secondary"
                data-testid="patient-booking-retry"
                @click="retry"
            >
                {{ t('patientBooking.retry') }}
            </button>
        </div>
        <p
            v-else-if="booking === null"
            class="field-error"
            role="alert"
            data-testid="patient-booking-not-found"
        >
            {{ t('patientBooking.notFound') }}
        </p>
        <template v-else>
            <dl class="grid gap-3 rounded-lg border border-accent-bg bg-secondary-bg p-4 sm:grid-cols-2">
                <div>
                    <dt class="text-sm text-primary-text-muted">
                        {{ t('bookingDashboard.columns.clinic') }}
                    </dt>
                    <dd class="font-medium">
                        {{ patientClinicName(booking, String(locale)) }}
                    </dd>
                </div>
                <div>
                    <dt class="text-sm text-primary-text-muted">
                        {{ t('bookingDashboard.columns.status') }}
                    </dt>
                    <dd
                        class="font-medium"
                        data-testid="patient-booking-status"
                    >
                        {{ booking.status ? t(appointmentStatusLabelKey(booking.status)) : '—' }}
                    </dd>
                </div>
                <div class="sm:col-span-2">
                    <dt class="text-sm text-primary-text-muted">
                        {{ t('bookingDashboard.columns.appointment') }}
                    </dt>
                    <dd>{{ booking.startsAt ? formatJapanDateTime(booking.startsAt, intlLocale(locale)) : '—' }}</dd>
                </div>
            </dl>

            <BookingPaymentInstructions
                v-if="booking.payment"
                :payment="booking.payment"
            />

            <form
                v-if="booking.canCancel"
                class="flex flex-col gap-3"
                @submit.prevent="confirmingCancel = true"
            >
                <label class="flex flex-col gap-1 text-sm">
                    <span>{{ t('patientBooking.reasonLabel') }}</span>
                    <textarea
                        v-model="reason"
                        class="field field-textarea"
                        rows="3"
                        maxlength="500"
                    />
                </label>
                <div
                    v-if="confirmingCancel"
                    class="flex flex-col gap-2 rounded-lg border border-error p-3"
                    role="alertdialog"
                    :aria-label="t('patientBooking.confirmCancel')"
                >
                    <p>{{ t('patientBooking.confirmCancel') }}</p>
                    <div class="flex flex-wrap gap-2">
                        <button
                            type="button"
                            class="btn btn-primary"
                            :disabled="cancelling"
                            data-testid="patient-booking-confirm-cancel"
                            :aria-busy="cancelling"
                            @click="cancel"
                        >
                            <ButtonSpinner v-if="cancelling" />
                            {{ t('patientBooking.yesCancel') }}
                        </button>
                        <button
                            type="button"
                            class="btn btn-secondary"
                            @click="confirmingCancel = false"
                        >
                            {{ t('patientBooking.keep') }}
                        </button>
                    </div>
                </div>
                <button
                    v-else
                    type="submit"
                    class="btn btn-secondary self-start"
                    data-testid="patient-booking-cancel"
                >
                    {{ t('patientBooking.cancel') }}
                </button>
            </form>
            <p
                v-else-if="booking.status === BookingAppointmentStatus.Cancelled"
                role="status"
            >
                {{ t('patientBooking.cancelled') }}
            </p>
            <!-- A cancelled or declined visit is over. Offer the next step instead of a dead end. -->
            <nav
                v-if="isClosed(booking)"
                class="flex flex-wrap items-center gap-3"
                :aria-label="t('patientBooking.nextSteps')"
                data-testid="patient-booking-next-steps"
            >
                <NuxtLink
                    v-if="booking.clinicId"
                    :to="localizedPath(`/${booking.clinicId}`, String(locale))"
                    class="btn btn-primary"
                    data-testid="patient-booking-book-again"
                >
                    {{ t('patientBooking.bookAgain') }}
                </NuxtLink>
                <a
                    :href="siteUrl('/', String(locale))"
                    class="link"
                    data-testid="patient-booking-home"
                >
                    {{ t('patientBooking.backHome', { site: t('common.siteName') }) }}
                </a>
            </nav>
            <p
                v-if="cancelError"
                class="field-error"
                role="alert"
                data-testid="patient-booking-cancel-error"
            >
                {{ cancelErrorMessage }}
            </p>
            <!-- A reload after a failed cancel did not get through. The booking above may be out of date. -->
            <button
                v-if="unavailable || rateLimited"
                type="button"
                class="btn btn-secondary self-start"
                :disabled="refreshing || cancelling"
                :aria-busy="refreshing"
                data-testid="patient-booking-retry"
                @click="retry"
            >
                <ButtonSpinner v-if="refreshing" />
                {{ t('patientBooking.retry') }}
            </button>
        </template>
    </div>
</template>

<script setup lang="ts">
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import BookingPaymentInstructions from '~/components/BookingPaymentInstructions.vue'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { BookingAppointmentStatus, type PatientBookingView } from '@findadoc/graphql'
import { definePageMeta, useHead } from '#imports'
import { useClinicBranding } from '~/composables/useClinicBranding'
import { appointmentStatusLabelKey } from '@findadoc/web-base/utils/booking/appointmentStatus'
import { patientClinicName } from '@findadoc/web-base/utils/booking/clinicBranding'
import { cancelPatientBooking, fetchPatientBooking, isBookingRefusal } from '~/utils/formQuery'
import { formatJapanDateTime } from '@findadoc/web-base/utils/booking/japanTime'
import { intlLocale } from '@findadoc/web-base/utils/intlLocale'
import { localizedPath } from '@findadoc/web-base/utils/localePath'
import { formatPageTitle } from '@findadoc/web-base/utils/site'
import { siteUrl } from '~/utils/siteLinks'

/**
 * `/manage#{token}`: the private link from the confirmation email. The site's old
 * `/book/manage` address redirects here and the browser keeps the fragment.
 * Not behind the preview gate, so a patient can always cancel.
 * The token is in the fragment, so it never reaches a server or CDN log.
 * Once the booking loads, a clinic with a clinic page gets its own header (online consult v2 §4).
 */
definePageMeta({
    ssr: false
})

const { t, locale } = useI18n()
const booking = ref<PatientBookingView | null>(null)
const loading = ref(true)
const reason = ref('')
const confirmingCancel = ref(false)
const cancelling = ref(false)
const cancelError = ref(false)
// A retry while a booking is on screen reloads it in place instead of blanking the page.
const refreshing = ref(false)
// The API refused the last call because this address made too many.
const rateLimited = ref(false)
// The API could not be reached or failed on its side, so the booking may well exist.
const unavailable = ref(false)
const clinicBranding = useClinicBranding()
let token = ''
// Counts lookups and cancels, so a slow lookup cannot replace what a later call put on screen.
let latestCall = 0

const CLOSED_STATUSES: readonly BookingAppointmentStatus[] = [
    BookingAppointmentStatus.Cancelled,
    BookingAppointmentStatus.Declined
]

/** A failed cancel whose reload also failed has not shown the latest status, so it says so. */
const cancelErrorMessage = computed(() => {
    if (rateLimited.value) {
        return t('patientBooking.tooManyRequests')
    }
    return unavailable.value
        ? t('patientBooking.unavailable', { site: t('common.siteName') })
        : t('patientBooking.cancelFailed')
})

function isClosed(view: PatientBookingView): boolean {
    return view.status !== null && view.status !== undefined && CLOSED_STATUSES.includes(view.status)
}

function showBranding(view: PatientBookingView | null): void {
    // An unknown or refused token keeps the branding of a booking already on screen.
    if (view === null) {
        return
    }
    clinicBranding.show(view.branding === null || view.branding === undefined
        ? null
        : { branding: view.branding, localeSelector: true })
}

async function loadBooking(): Promise<void> {
    const call = ++latestCall
    const loaded = token === '' ? null : await fetchPatientBooking(token)
    if (call !== latestCall) {
        return
    }
    rateLimited.value = loaded === 'rateLimited'
    unavailable.value = loaded === 'unavailable'
    // Only the API's answer that no booking has this token is "not found". A booking already
    // on screen stays there when a reload after a cancel fails to get through.
    if (isBookingRefusal(loaded) && booking.value !== null && (rateLimited.value || unavailable.value)) {
        return
    }
    booking.value = isBookingRefusal(loaded) ? null : loaded
    showBranding(booking.value)
}

/** Ask again with the token kept in memory. The address bar no longer holds it. */
async function retry(): Promise<void> {
    // A lookup started during a cancel could answer with the booking from before it.
    if (cancelling.value) {
        return
    }
    const pending = booking.value === null ? loading : refreshing
    pending.value = true
    await loadBooking()
    pending.value = false
    if (!unavailable.value && !rateLimited.value) {
        cancelError.value = false
    }
}

async function cancel(): Promise<void> {
    latestCall += 1
    cancelling.value = true
    cancelError.value = false
    const updated = await cancelPatientBooking(token, reason.value)
    cancelling.value = false
    confirmingCancel.value = false
    if (isBookingRefusal(updated)) {
        cancelError.value = true
        if (updated === 'rateLimited') {
            // Another lookup would be refused too. Keep the booking on screen.
            rateLimited.value = true
            return
        }
        await loadBooking()
        return
    }
    rateLimited.value = false
    unavailable.value = false
    booking.value = updated
    showBranding(updated)
}

onMounted(async () => {
    token = window.location.hash.replace(/^#/, '').trim()
    // The token cancels the visit. Drop it from the URL so later page views,
    // error reports, and screenshots of the address bar do not carry it.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
    await loadBooking()
    loading.value = false
})

useHead(() => ({
    title: formatPageTitle(t('patientBooking.heading')),
    meta: [
        { name: 'robots', content: 'noindex', key: 'robots' },
        { name: 'referrer', content: 'no-referrer', key: 'referrer' }
    ]
}))
</script>
