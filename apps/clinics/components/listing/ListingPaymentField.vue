<template>
    <fieldset
        class="flex flex-col gap-3"
        data-testid="listing-payment"
    >
        <legend class="field-label">
            {{ t('listing.fields.payment') }}
        </legend>
        <p class="field-hint">
            {{ t('listing.fields.paymentHint') }}
        </p>
        <div
            v-for="paymentType in PAYMENT_TYPES"
            :key="paymentType"
            class="flex flex-col gap-2"
        >
            <label class="flex items-center gap-2 text-primary-text">
                <input
                    type="checkbox"
                    class="size-4 accent-primary"
                    :checked="hasPaymentType(options, paymentType)"
                    :disabled="disabled"
                    :data-testid="`listing-payment-${paymentType}`"
                    @change="onTypeChange(paymentType, $event)"
                >
                <span>{{ paymentTypeLabel(paymentType, t) }}</span>
            </label>
            <div
                v-if="brandsForPaymentType(paymentType).length > 0 && hasPaymentType(options, paymentType)"
                class="ml-6 flex flex-wrap gap-x-4 gap-y-2"
            >
                <label
                    v-for="brand in brandsForPaymentType(paymentType)"
                    :key="brand"
                    class="flex items-center gap-2 text-sm text-primary-text"
                >
                    <input
                        type="checkbox"
                        class="size-4 accent-primary"
                        :checked="hasPaymentBrand(options, paymentType, brand)"
                        :disabled="disabled"
                        :data-testid="`listing-payment-${paymentType}-${brand}`"
                        @change="onBrandChange(paymentType, brand, $event)"
                    >
                    <span>{{ paymentBrandLabel(brand, t) }}</span>
                </label>
            </div>
        </div>
    </fieldset>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PaymentOption, PaymentType } from '@findadoc/graphql'
import { PAYMENT_TYPES, type PaymentBrand } from '@findadoc/utils'
import {
    brandsForPaymentType,
    hasPaymentBrand,
    hasPaymentType,
    paymentBrandLabel,
    paymentTypeLabel,
    togglePaymentBrand,
    togglePaymentType
} from '@findadoc/web-base/utils/paymentOptions'

/** Payment types and brands from the controlled list. Nothing checked is unknown on the clinic page. */
defineProps<{ disabled?: boolean }>()
const { t } = useI18n()
const options = defineModel<PaymentOption[]>({ required: true })

function isChecked(event: Event): boolean {
    return event.target instanceof HTMLInputElement && event.target.checked
}

function onTypeChange(paymentType: PaymentType, event: Event): void {
    options.value = togglePaymentType(options.value, paymentType, isChecked(event))
}

function onBrandChange(paymentType: PaymentType, brand: PaymentBrand, event: Event): void {
    options.value = togglePaymentBrand(options.value, paymentType, brand, isChecked(event))
}
</script>
