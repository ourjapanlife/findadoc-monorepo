<template>
    <div
        class="card flex flex-col gap-3 p-4"
        data-testid="clinic-booking-sms-code"
    >
        <h3 class="font-semibold">
            {{ t('bookingPage.smsCode.heading') }}
        </h3>
        <p
            id="booking-sms-code-help"
            class="text-sm text-primary-text-muted"
        >
            {{ t('bookingPage.smsCode.sent', { phone }) }}
        </p>
        <label
            for="booking-sms-code"
            class="font-semibold"
        >{{ t('bookingPage.smsCode.label') }}</label>
        <input
            id="booking-sms-code"
            :value="modelValue"
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            class="field max-w-40 tracking-widest"
            aria-describedby="booking-sms-code-help"
            :aria-invalid="error !== ''"
            data-testid="clinic-booking-sms-code-input"
            @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        >
        <p
            v-if="error"
            class="field-error"
            role="alert"
            data-testid="clinic-booking-sms-code-error"
        >
            {{ error }}
        </p>
        <button
            type="button"
            class="self-start text-sm text-primary underline"
            :disabled="sending"
            data-testid="clinic-booking-sms-code-resend"
            @click="emit('resend')"
        >
            {{ t('bookingPage.smsCode.resend') }}
        </button>
    </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
    modelValue: string
    /** The number as the patient typed it, so they can see where the code went. */
    phone: string
    error: string
    sending: boolean
}>()

const emit = defineEmits<{
    'update:modelValue': [value: string]
    resend: []
}>()

const { t } = useI18n()
</script>
