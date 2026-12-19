<template>
    <section
        class="flex flex-col gap-3 rounded-lg border border-accent-bg bg-secondary-bg p-4"
        aria-labelledby="booking-payment-heading"
        data-testid="patient-booking-payment"
    >
        <h2
            id="booking-payment-heading"
            class="text-lg font-semibold"
        >
            {{ t('patientBooking.payment.heading') }}
        </h2>
        <p>{{ t('patientBooking.payment.intro') }}</p>
        <dl
            v-if="payment.method || payment.feeJpy !== null"
            class="grid gap-2 sm:grid-cols-2"
        >
            <div v-if="payment.method">
                <dt class="text-sm text-primary-text-muted">
                    {{ t('patientBooking.payment.method') }}
                </dt>
                <dd data-testid="patient-booking-payment-method">
                    {{ t(paymentMethodLabelKey(payment.method)) }}
                </dd>
            </div>
            <div v-if="payment.feeJpy !== null && payment.feeJpy !== undefined">
                <dt class="text-sm text-primary-text-muted">
                    {{ t('patientBooking.payment.fee') }}
                </dt>
                <dd data-testid="patient-booking-payment-fee">
                    {{ formatFeeJpy(payment.feeJpy, intlLocale(locale)) }}
                </dd>
            </div>
        </dl>
        <a
            v-if="cardUrl"
            :href="cardUrl"
            class="btn btn-primary self-start"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="patient-booking-payment-card"
        >
            {{ t('patientBooking.payment.cardLink') }}
        </a>
        <p v-else-if="payment.method === BookingPaymentMethod.CreditCard && payment.cardSentByStaff">
            {{ t('patientBooking.payment.cardSentByStaff') }}
        </p>
        <template v-else-if="payment.bank">
            <p>{{ t('patientBooking.payment.bankIntro') }}</p>
            <dl
                lang="ja-JP"
                class="grid gap-2 sm:grid-cols-2"
                data-testid="patient-booking-payment-bank"
            >
                <div
                    v-for="row in bankRows(payment.bank)"
                    :key="row.label"
                >
                    <dt class="text-sm text-primary-text-muted">
                        {{ row.label }}
                    </dt>
                    <dd class="font-medium">
                        {{ row.value }}
                    </dd>
                </div>
            </dl>
        </template>
        <template v-else-if="payPayQr">
            <p>{{ t('patientBooking.payment.payPayIntro') }}</p>
            <img
                :src="payPayQr"
                :alt="t('patientBooking.payment.payPayAlt')"
                width="240"
                class="h-auto max-w-full self-start"
                data-testid="patient-booking-payment-paypay"
            >
        </template>
        <p
            v-else
            data-testid="patient-booking-payment-fallback"
        >
            {{ t('patientBooking.payment.fallback') }}
        </p>
    </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BookingPaymentMethod, type PatientBankDetails, type PatientPaymentInstructions } from '@findadoc/graphql'
import { paymentMethodLabelKey } from '@findadoc/web-base/utils/booking/appointmentStatus'
import { intlLocale } from '@findadoc/web-base/utils/intlLocale'
import { ACCOUNT_TYPE_JA, BANK_LABELS_JA, formatFeeJpy } from '~/utils/paymentBank'

/**
 * How to pay a visit that waits for payment, on the manage page. A patient who booked with
 * SMS and no email gets no payment email, so this is where they find the instructions.
 */
const props = defineProps<{ payment: PatientPaymentInstructions }>()

const { t, locale } = useI18n()

/** The clinic's card link, only when it is an https URL. */
const cardUrl = computed(() => safeHttpsUrl(props.payment.cardUrl))

/** The QR only as an image data: URL, never any other scheme. */
const payPayQr = computed(() => {
    const url = props.payment.payPayQrDataUrl ?? ''
    return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url) ? url : undefined
})

function safeHttpsUrl(value: string | null | undefined): string | undefined {
    if (value === null || value === undefined) {
        return undefined
    }
    try {
        return new URL(value).protocol === 'https:' ? value : undefined
    } catch {
        return undefined
    }
}

function bankRows(bank: PatientBankDetails): Array<{ label: string, value: string }> {
    return [
        { label: BANK_LABELS_JA.bankName, value: bank.bankName },
        { label: BANK_LABELS_JA.bankBranch, value: bank.bankBranch },
        { label: BANK_LABELS_JA.accountType, value: ACCOUNT_TYPE_JA[bank.accountType] },
        { label: BANK_LABELS_JA.accountNumber, value: bank.accountNumber },
        { label: BANK_LABELS_JA.accountHolder, value: bank.accountHolder }
    ]
}
</script>
