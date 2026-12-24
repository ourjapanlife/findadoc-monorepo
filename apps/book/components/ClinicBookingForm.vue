<template>
    <div
        data-testid="clinic-booking"
        class="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-10 landscape:px-12"
    >
        <div class="flex flex-col-reverse gap-4 sm:flex-row sm:items-start sm:justify-between">
            <header class="flex min-w-0 flex-col gap-3">
                <p class="eyebrow">
                    {{ t('bookingPage.eyebrow') }}
                </p>
                <h1
                    class="page-title-sm"
                    data-testid="clinic-booking-heading"
                >
                    {{ t('bookingPage.heading', { clinic: clinicName }) }}
                </h1>
                <p class="text-primary-text-muted">
                    {{ t('bookingPage.lead') }}
                </p>
            </header>
            <BookLocalePicker class="shrink-0 self-end sm:self-auto" />
        </div>

        <div
            v-if="submitted"
            class="card flex flex-col gap-3 p-6"
            data-testid="clinic-booking-success"
        >
            <h2 class="text-lg font-semibold">
                {{ t('bookingPage.successHeading') }}
            </h2>
            <p class="text-primary-text-muted">
                {{ t('bookingPage.successBody') }}
            </p>
            <!-- A form that asks how the patient pays: the visit is not confirmed until the clinic has the payment (§3.1). -->
            <p
                v-if="pendingPayment"
                role="note"
                class="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-primary-text"
                data-testid="clinic-booking-pending-payment"
            >
                {{ t(smsOnly ? PAYMENT_HINT_NO_EMAIL_KEY : PAYMENT_HINT_KEY) }}
            </p>
            <p
                v-if="submissionId"
                class="text-sm text-primary-text-muted"
            >
                {{ t('bookingPage.reference', { id: submissionId }) }}
            </p>
            <div
                v-if="manageUrl"
                class="flex flex-col gap-1"
            >
                <p class="text-sm">
                    {{ smsOnly ? t('bookingPage.manageLinkHelpSms') : t('bookingPage.manageLinkHelp') }}
                </p>
                <NuxtLink
                    :to="manageUrl"
                    class="break-all text-primary underline"
                    data-testid="clinic-booking-manage-link"
                >
                    {{ t('bookingPage.manageLink') }}
                </NuxtLink>
            </div>
        </div>

        <form
            v-else
            novalidate
            class="card flex flex-col gap-5 p-6"
            data-testid="clinic-booking-form"
            @submit.prevent="onSubmit"
        >
            <Stepper
                v-model="stepIndex"
                :steps="formSteps"
                :validate-leaving="validateLeaving"
                :nav-label="t('bookingPage.stepsNav')"
                :next-label="t('bookingPage.next')"
                :previous-label="t('bookingPage.previous')"
                :progress-label="t('bookingPage.stepOf', {
                    current: stepIndex + 1,
                    total: formSteps.length,
                })"
            >
                <div class="flex flex-col gap-4">
                    <BookingDoctorPicker
                        v-if="showSlot"
                        v-model:practitioner-id="practitionerId"
                        v-model:spoken-languages="spokenLanguages"
                        :practitioners="form.practitioners"
                        :languages="form.languages"
                        :offers-interpretation="form.offersInterpretation"
                        :interpreters="form.interpreters"
                    />
                    <BookingSlotPicker
                        v-if="showSlot"
                        v-model="selectedStart"
                        :clinic-id="clinicKey"
                        :allowed-durations="form.allowedDurations"
                        :duration-minutes="durationMinutes"
                        :initial-day="query.start"
                        :practitioner-id="practitionerId"
                        :spoken-languages="spokenLanguages"
                        @update:duration-minutes="durationMinutes = $event"
                    />

                    <div
                        v-if="showSmsOptIn"
                        class="flex flex-col gap-1"
                        data-testid="clinic-booking-sms-opt-in"
                    >
                        <label class="flex cursor-pointer items-start gap-3">
                            <input
                                v-model="smsOptIn"
                                type="checkbox"
                                class="mt-0.5 size-5 shrink-0 accent-primary"
                                aria-describedby="booking-sms-opt-in-help"
                                data-testid="clinic-booking-sms-opt-in-toggle"
                            >
                            <span class="font-semibold">{{ t('bookingPage.smsOptIn.label') }}</span>
                        </label>
                        <p
                            id="booking-sms-opt-in-help"
                            class="ml-8 text-sm text-primary-text-muted"
                        >
                            {{ t('bookingPage.smsOptIn.help') }}
                        </p>
                    </div>

                    <div
                        v-for="field in visibleFields"
                        :key="field.id"
                        class="flex flex-col"
                    >
                        <label
                            v-if="field.type !== BookingFormFieldType.File"
                            :for="`booking-${field.id}`"
                            class="field-label"
                        >
                            {{ fieldLabel(field) }}
                            <span
                                v-if="!isRequired(field)"
                                class="ml-1 font-normal text-primary-text-muted"
                            >({{ t('bookingPage.optional') }})</span>
                        </label>
                        <span
                            v-else
                            class="field-label"
                        >
                            {{ fieldLabel(field) }}
                            <span
                                v-if="!isRequired(field)"
                                class="ml-1 font-normal text-primary-text-muted"
                            >({{ t('bookingPage.optional') }})</span>
                        </span>

                        <input
                            v-if="field.type === BookingFormFieldType.Number"
                            :id="`booking-${field.id}`"
                            :value="fieldText(values[field.id])"
                            class="field"
                            type="number"
                            :required="isRequired(field)"
                            :min="field.min ?? undefined"
                            :max="field.max ?? undefined"
                            :placeholder="fieldPlaceholder(field)"
                            :data-testid="`clinic-booking-field-${field.id}`"
                            @input="onNumberInput(field.id, $event)"
                            @blur="touch(field.id)"
                        >

                        <input
                            v-else-if="field.type === BookingFormFieldType.Date"
                            :id="`booking-${field.id}`"
                            v-model="values[field.id]"
                            class="field"
                            type="date"
                            :required="isRequired(field)"
                            :min="japanDateYearsFromToday(field.min)"
                            :max="japanDateYearsFromToday(field.max)"
                            :autocomplete="autocompleteFor(field)"
                            :aria-describedby="fieldHint(field) ? `booking-${field.id}-hint` : undefined"
                            :data-testid="`clinic-booking-field-${field.id}`"
                            @blur="touch(field.id)"
                        >

                        <input
                            v-else-if="isTextLike(field.type)"
                            :id="`booking-${field.id}`"
                            v-model="values[field.id]"
                            class="field"
                            :type="inputType(field.type)"
                            :required="isRequired(field)"
                            :maxlength="field.maxLength ?? undefined"
                            :placeholder="fieldPlaceholder(field)"
                            :autocomplete="autocompleteFor(field)"
                            :aria-describedby="fieldHint(field) ? `booking-${field.id}-hint` : undefined"
                            :data-testid="`clinic-booking-field-${field.id}`"
                            @blur="touch(field.id)"
                        >

                        <textarea
                            v-else-if="field.type === BookingFormFieldType.Textarea"
                            :id="`booking-${field.id}`"
                            v-model="values[field.id]"
                            class="field min-h-28"
                            :required="isRequired(field)"
                            :maxlength="field.maxLength ?? undefined"
                            :placeholder="fieldPlaceholder(field)"
                            :autocomplete="autocompleteFor(field)"
                            :aria-describedby="fieldHint(field) ? `booking-${field.id}-hint` : undefined"
                            :data-testid="`clinic-booking-field-${field.id}`"
                            @blur="touch(field.id)"
                        />

                        <label
                            v-else-if="field.type === BookingFormFieldType.File"
                            class="flex h-12 w-full cursor-pointer items-center justify-between gap-3
                                rounded-lg border border-border-strong bg-secondary-bg pr-1.5 pl-3
                                text-sm hover:border-primary"
                        >
                            <input
                                :id="`booking-${field.id}`"
                                type="file"
                                class="sr-only"
                                :accept="field.accept ?? undefined"
                                :capture="field.id === 'selfie' ? 'user' : undefined"
                                :required="isRequired(field) && !uploadIds[field.id]"
                                :aria-label="fieldLabel(field)"
                                :data-testid="`clinic-booking-field-${field.id}`"
                                @change="onFileChange(field, $event)"
                            >
                            <span
                                class="min-w-0 truncate"
                                :class="fileNames[field.id] ? 'text-primary-text' : 'text-primary-text-muted'"
                            >
                                {{ fileNames[field.id] || filePrompt(field) }}
                            </span>
                            <span
                                class="inline-flex h-8 shrink-0 items-center rounded-md bg-primary px-3
                                    text-sm font-semibold text-primary-text-inverted"
                            >
                                {{ t('bookingPage.browse') }}
                            </span>
                        </label>

                        <select
                            v-else-if="field.type === BookingFormFieldType.Select"
                            :id="`booking-${field.id}`"
                            v-model="values[field.id]"
                            class="field"
                            :required="isRequired(field)"
                            :autocomplete="autocompleteFor(field)"
                            :aria-describedby="fieldHint(field) ? `booking-${field.id}-hint` : undefined"
                            :data-testid="`clinic-booking-field-${field.id}`"
                            @blur="touch(field.id)"
                        >
                            <option value="">
                                {{ t('bookingPage.selectPlaceholder') }}
                            </option>
                            <option
                                v-for="option in field.options ?? []"
                                :key="option.value"
                                :value="option.value"
                            >
                                {{ option.label || t(option.labelKey) }}
                            </option>
                        </select>

                        <BookingInsuranceGuide
                            v-if="field.id === 'insuranceType'"
                            class="mt-3"
                            :type="fieldText(values.insuranceType)"
                        />

                        <p
                            v-if="fieldHint(field)"
                            :id="`booking-${field.id}-hint`"
                            class="field-hint mt-1.5"
                            :data-testid="`clinic-booking-hint-${field.id}`"
                        >
                            {{ fieldHint(field) }}
                        </p>

                        <p
                            v-if="visibleError(field.id)"
                            class="field-error"
                            role="alert"
                        >
                            {{ visibleError(field.id) }}
                        </p>
                    </div>

                    <p
                        v-if="formError"
                        class="field-error"
                        role="alert"
                        data-testid="clinic-booking-form-error"
                    >
                        {{ formError }}
                    </p>
                    <p
                        v-if="isLastStep"
                        class="text-sm text-primary-text-muted"
                    >
                        {{ t('bookingPage.privacyNote') }}
                    </p>
                    <fieldset
                        v-if="isLastStep"
                        class="flex flex-col gap-3"
                    >
                        <legend class="sr-only">
                            {{ t('bookingPage.confirmationsLegend') }}
                        </legend>
                        <label class="flex items-start gap-2 text-sm text-primary-text">
                            <input
                                v-model="confirmations.confirmedInJapan"
                                type="checkbox"
                                class="mt-1"
                                required
                                data-testid="clinic-booking-confirm-in-japan"
                            >
                            <span>{{ t('bookingPage.confirmInJapan') }}</span>
                        </label>
                        <label class="flex items-start gap-2 text-sm text-primary-text">
                            <input
                                v-model="confirmations.healthDataConsent"
                                type="checkbox"
                                class="mt-1"
                                required
                                data-testid="clinic-booking-health-consent"
                            >
                            <span>
                                {{ t('bookingPage.healthDataConsent', { clinic: clinicName }) }}
                                <a
                                    :href="privacyPolicyUrl"
                                    class="text-primary underline"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >{{ t('bookingPage.privacyPolicyLink') }}
                                    <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span></a>
                            </span>
                        </label>
                    </fieldset>
                    <BookingSmsCode
                        v-if="isLastStep && smsVerificationId !== ''"
                        v-model="smsCode"
                        :phone="smsCodePhone"
                        :error="smsCodeError"
                        :sending="submitting"
                        @resend="resendSmsCode"
                    />
                </div>

                <template #action>
                    <button
                        type="submit"
                        class="btn btn-primary"
                        data-testid="clinic-booking-submit"
                        :aria-busy="submitting"
                        :disabled="submitting || !confirmationsComplete"
                    >
                        <ButtonSpinner v-if="submitting" />
                        {{ submitLabel }}
                    </button>
                </template>
            </Stepper>
        </form>
    </div>
</template>

<script setup lang="ts">
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { putBookingFile } from '@findadoc/web-base/utils/booking/putBookingFile'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
    BookingAppointmentStatus,
    BookingFormFieldType,
    type BookingForm,
    type BookingFormField,
    type Locale
} from '@findadoc/graphql'
import { useUnsavedChanges } from '@findadoc/web-base/composables/useUnsavedChanges'
import {
    clearBookingAutofill,
    isBookingAutofillHost,
    readBookingAutofill,
    writeBookingAutofill
} from '~/utils/localhostAutofill'
import {
    bookingClinicKey,
    bookingConfirmationsComplete,
    isBookingRefusal,
    requestBookingSmsCode,
    requestBookingUploadUrl,
    submitBookingForm,
    type BookingConfirmations,
    type BookingRefusal
} from '~/utils/formQuery'
import {
    clearBookingDraftMemory,
    rememberBookingDraft,
    takeBookingDraft
} from '~/utils/draftMemory'
import { localizedPath } from '@findadoc/web-base/utils/localePath'
import { patientClinicName } from '@findadoc/web-base/utils/booking/clinicBranding'
import { resolveDuration } from '@findadoc/web-base/utils/booking/durations'
import {
    dateAnswerIsValid,
    fieldIsShown,
    japanDateYearsFromToday,
    phoneAnswer,
    smsCodeResponseIsCurrent,
    smsNotMobileMessageKey
} from '~/utils/formFields'
import type { BookingQuery } from '@findadoc/web-base/utils/booking/query'
import { useRequestHost } from '~/composables/useRequestHost'
import { siteUrl } from '~/utils/siteLinks'
import Stepper from '~/components/Stepper.vue'
import BookingDoctorPicker from '~/components/BookingDoctorPicker.vue'
import BookingInsuranceGuide from '~/components/BookingInsuranceGuide.vue'
import BookingSmsCode from '~/components/BookingSmsCode.vue'

const EMAIL_FIELD_ID = 'email'
const PHONE_FIELD_ID = 'phone'

const props = withDefaults(defineProps<{
    form: BookingForm
    query?: BookingQuery
}>(), {
    query: () => ({})
})

const { t, locale, te } = useI18n()
const { hostname } = useRequestHost()

const values = reactive<Record<string, string>>({})
const uploadIds = reactive<Record<string, string>>({})
const fileNames = reactive<Record<string, string>>({})
const pendingFiles = reactive<Record<string, File | undefined>>({})
const touched = reactive<Record<string, boolean>>({})
const fieldErrors = reactive<Record<string, string>>({})
const formError = ref('')
// "I am currently in Japan" and the health-data consent. Submit stays disabled until both are ticked.
const confirmations = reactive<BookingConfirmations>({ confirmedInJapan: false, healthDataConsent: false })
const confirmationsComplete = computed(() => bookingConfirmationsComplete(confirmations))
const privacyPolicyUrl = computed(() => siteUrl('/privacypolicy', String(locale.value)))
const clinicName = computed(() => patientClinicName(props.form, String(locale.value)))
const submitting = ref(false)
const submitted = ref(false)
const submissionId = ref('')
const pendingPayment = ref(false)
const manageUrl = ref('')
const selectedStart = ref<string | null>(props.query.start ?? null)
const durationMinutes = ref(resolveDuration(
    props.query.duration,
    props.form.allowedDurations,
    props.form.defaultDuration
))
// ?practitioner= preselects a doctor at this clinic. Anyone else falls back to "any doctor".
const practitionerId = ref<string | null>(props.form.practitioners.some(practitioner =>
    practitioner.id === props.query.practitioner)
    ? props.query.practitioner ?? null
    : null)
const spokenLanguages = ref<Locale[]>([])
// SMS as well as email. The box shows only when the clinic offers SMS, and starts unticked.
const smsOptIn = ref(false)
const bySms = computed(() => props.form.offersSms && smsOptIn.value)
// Set at submit: SMS with no email, so the manage link arrives by SMS only.
const smsOnly = ref(false)
// Texts go only to a number the patient confirmed with the code sent to it. The code stays in memory.
const smsVerificationId = ref('')
const smsCode = ref('')
const smsCodePhone = ref('')
const smsCodeError = ref('')
const submitLabel = computed(() => {
    if (submitting.value) {
        return t('bookingPage.submitting')
    }
    return bySms.value && smsVerificationId.value === '' ? t('bookingPage.smsCode.send') : t('bookingPage.submit')
})
// The payment hint promises an email with the payment instructions. A patient who chose SMS and left
// the email empty gets a text that links to them on the manage page instead.
const PAYMENT_HINT_KEY = 'bookingPage.hints.paymentMethod'
const PAYMENT_HINT_NO_EMAIL_KEY = 'bookingPage.hints.paymentMethodNoEmail'
const noEmailBySms = computed(() => bySms.value && fieldText(values[EMAIL_FIELD_ID]) === '')
const clinicKey = computed(() => bookingClinicKey(props.form))
const stepIndex = ref(0)

const formSteps = computed(() => {
    const keys: string[] = []
    for (const field of props.form.fields) {
        if (!keys.includes(field.stepKey)) {
            keys.push(field.stepKey)
        }
    }
    return keys.map(key => ({
        key,
        label: te(`bookingPage.steps.${key}`) ? t(`bookingPage.steps.${key}`) : key
    }))
})

const currentStepKey = computed(() => formSteps.value[stepIndex.value]?.key ?? '')
const visibleFields = computed(() =>
    props.form.fields.filter(field => field.stepKey === currentStepKey.value && isShown(field)))

/** Self-described gender appears only after "Other"; the backup handle after any app. */
function isShown(field: BookingFormField): boolean {
    return fieldIsShown(field, fieldId => fieldText(values[fieldId]))
}

/**
 * With SMS the email is optional, for a patient who has none, and the phone is
 * required because it is how the clinic reaches them. The API applies the same rule.
 */
function isRequired(field: BookingFormField): boolean {
    if (!bySms.value) {
        return field.required
    }
    return field.id === PHONE_FIELD_ID || (field.required && field.id !== EMAIL_FIELD_ID)
}

// The box sits on the step that asks for email, which is the contact step on every form.
const showSmsOptIn = computed(() => props.form.offersSms
  && props.form.fields.some(field => field.id === EMAIL_FIELD_ID && field.stepKey === currentStepKey.value))

function clearSmsCode() {
    smsVerificationId.value = ''
    smsCode.value = ''
    smsCodePhone.value = ''
    smsCodeError.value = ''
}

// A code is for one number. Another number, or unticking SMS, needs a new code.
watch([() => fieldText(values[PHONE_FIELD_ID]), bySms], ([phone, sms]) => {
    if (smsVerificationId.value !== '' && (!sms || phone !== smsCodePhone.value)) {
        clearSmsCode()
    }
})

// Ticking or unticking changes whether email and phone are required, so a shown error is checked again.
watch(smsOptIn, () => {
    for (const fieldId of [EMAIL_FIELD_ID, PHONE_FIELD_ID]) {
        if (touched[fieldId]) {
            validateField(fieldId)
        }
    }
})
const isLastStep = computed(() => stepIndex.value >= formSteps.value.length - 1)
const showSlot = computed(() => {
    if (formSteps.value.some(step => step.key === 'visit')) {
        return currentStepKey.value === 'visit'
    }
    return isLastStep.value
})

const autofillEnabled = computed(() => isBookingAutofillHost(hostname))

for (const field of props.form.fields) {
    if (field.type !== BookingFormFieldType.File) {
        values[field.id] = ''
    }
}

const formSnapshot = computed(() => ({
    values: { ...values },
    uploadIds: { ...uploadIds },
    fileNames: { ...fileNames },
    selectedStart: selectedStart.value
}))

const { makeNonDirty, isDirty } = useUnsavedChanges({
    mode: 'create',
    data: { source: formSnapshot }
})

watch(isDirty, () => {
    // registry handles leave/beforeunload; keep for template consumers if needed
})

const resumedDraft = takeBookingDraft(props.form.id, props.form.version)
if (resumedDraft !== null) {
    for (const field of props.form.fields) {
        if (field.type === BookingFormFieldType.File) {
            continue
        }
        const saved = resumedDraft.values[field.id]
        if (typeof saved === 'string') {
            values[field.id] = saved
        }
    }
    selectedStart.value = resumedDraft.startsAt
    practitionerId.value = resumedDraft.practitionerId
    spokenLanguages.value = resumedDraft.spokenLanguages as Locale[]
    smsOptIn.value = resumedDraft.smsOptIn
    const lastStep = Math.max(formSteps.value.length - 1, 0)
    stepIndex.value = Math.min(Math.max(resumedDraft.stepIndex, 0), lastStep)
    for (const [id, uploadId] of Object.entries(resumedDraft.uploadIds)) {
        uploadIds[id] = uploadId
    }
    for (const [id, name] of Object.entries(resumedDraft.fileNames)) {
        fileNames[id] = name
    }
    for (const [id, file] of Object.entries(resumedDraft.files)) {
        pendingFiles[id] = file
    }
}

const AUTOFILL_DEBOUNCE_MS = 400
let autofillTimer: ReturnType<typeof setTimeout> | undefined
let autofillReady = false

function scalarDraft(): Record<string, string> {
    const scalar: Record<string, string> = {}
    for (const field of props.form.fields) {
        if (field.type === BookingFormFieldType.File) {
            continue
        }
        scalar[field.id] = fieldText(values[field.id])
    }
    return scalar
}

function persistAutofill(): void {
    if (!autofillEnabled.value || submitted.value) {
        return
    }
    const scalar = scalarDraft()
    const hasText = Object.values(scalar).some(value => fieldText(value) !== '')
      || selectedStart.value !== null
    if (!hasText) {
        clearBookingAutofill(props.form.id, hostname)
        return
    }
    writeBookingAutofill(
        props.form.id,
        props.form.version,
        scalar,
        hostname,
        selectedStart.value
    )
}

function scheduleAutofill(): void {
    if (!autofillReady || !autofillEnabled.value || submitted.value) {
        return
    }
    if (autofillTimer !== undefined) {
        clearTimeout(autofillTimer)
    }
    autofillTimer = setTimeout(() => {
        autofillTimer = undefined
        persistAutofill()
    }, AUTOFILL_DEBOUNCE_MS)
}

function flushAutofill(): void {
    if (!autofillReady) {
        return
    }
    if (autofillTimer !== undefined) {
        clearTimeout(autofillTimer)
        autofillTimer = undefined
    }
    persistAutofill()
}

watch(values, scheduleAutofill, { deep: true })
watch(selectedStart, scheduleAutofill)

function rememberCurrentDraft(): void {
    if (submitted.value) {
        clearBookingDraftMemory()
        return
    }
    const files: Record<string, File> = {}
    for (const [id, file] of Object.entries(pendingFiles)) {
        if (file !== undefined) {
            files[id] = file
        }
    }
    rememberBookingDraft({
        formId: props.form.id,
        formVersion: props.form.version,
        values: { ...values },
        startsAt: selectedStart.value,
        practitionerId: practitionerId.value,
        spokenLanguages: [...spokenLanguages.value],
        smsOptIn: smsOptIn.value,
        stepIndex: stepIndex.value,
        uploadIds: { ...uploadIds },
        fileNames: { ...fileNames },
        files
    })
}

onMounted(() => {
    if (!autofillEnabled.value) {
        return
    }
    if (resumedDraft !== null) {
        autofillReady = true
        window.addEventListener('pagehide', flushAutofill)
        return
    }
    const draft = readBookingAutofill(props.form.id, hostname)
    if (draft !== null && draft.formVersion === props.form.version) {
        for (const field of props.form.fields) {
            if (field.type === BookingFormFieldType.File) {
                continue
            }
            const saved = draft.values[field.id]
            if (typeof saved === 'string' && saved !== '') {
                values[field.id] = saved
            }
        }
        if (draft.startsAt !== null) {
            selectedStart.value = draft.startsAt
        }
    }
    autofillReady = true
    window.addEventListener('pagehide', flushAutofill)
})

onBeforeUnmount(() => {
    window.removeEventListener('pagehide', flushAutofill)
    flushAutofill()
    rememberCurrentDraft()
})

function fieldLabel(field: BookingFormField): string {
    if (field.label) {
        return field.label
    }
    // The insurance upload is named after the proof the patient said they have.
    const insuranceType = fieldText(values.insuranceType)
    const insuranceKey = `bookingPage.insuranceUpload.${insuranceType}`
    if (field.id === 'insuranceDocument' && insuranceType !== '' && te(insuranceKey)) {
        return t(insuranceKey)
    }
    return te(field.labelKey) ? t(field.labelKey) : field.id
}

function filePrompt(field: BookingFormField): string {
    if (field.id === 'selfie') {
        return t('bookingPage.choosePhoto')
    }
    return t('bookingPage.chooseFile')
}

function fieldPlaceholder(field: BookingFormField): string {
    if (!field.placeholderKey) {
        return ''
    }
    return te(field.placeholderKey) ? t(field.placeholderKey) : ''
}

/** Why the field is asked, such as the purpose notice on date of birth and gender. */
function fieldHint(field: BookingFormField): string {
    if (!field.hintKey) {
        return ''
    }
    const hintKey = field.hintKey === PAYMENT_HINT_KEY && noEmailBySms.value
        ? PAYMENT_HINT_NO_EMAIL_KEY
        : field.hintKey
    return te(hintKey) ? t(hintKey) : ''
}

function isTextLike(type: BookingFormFieldType): boolean {
    return type === BookingFormFieldType.Email
      || type === BookingFormFieldType.Phone
      || type === BookingFormFieldType.Number
      || type === BookingFormFieldType.Text
}

function inputType(type: BookingFormFieldType): string {
    if (type === BookingFormFieldType.Email) {
        return 'email'
    }
    if (type === BookingFormFieldType.Phone) {
        return 'tel'
    }
    if (type === BookingFormFieldType.Number) {
        return 'number'
    }
    return 'text'
}

function autocompleteFor(field: BookingFormField): string {
    if (field.id === 'email' || field.type === BookingFormFieldType.Email) {
        return 'email'
    }
    if (field.id === 'phone' || field.type === BookingFormFieldType.Phone) {
        return 'tel'
    }
    if (field.id === 'fullName') {
        return 'name'
    }
    if (field.id === 'dateOfBirth') {
        return 'bday'
    }
    if (field.id === 'gender') {
        return 'sex'
    }
    if (field.id === 'addressInJapan') {
        return 'street-address'
    }
    return 'off'
}

function onNumberInput(fieldId: string, event: Event): void {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) {
        return
    }
    values[fieldId] = target.value
}

function touch(fieldId: string) {
    touched[fieldId] = true
    showNormalisedPhone(fieldId)
    validateField(fieldId)
}

/** A JP phone is rewritten as 090-1234-5678 when the patient leaves it, the form the clinic stores. */
function showNormalisedPhone(fieldId: string): void {
    const field = props.form.fields.find(item => item.id === fieldId)
    if (field?.type !== BookingFormFieldType.Phone || field.phoneRegion === null || field.phoneRegion === undefined) {
        return
    }
    const normalised = phoneAnswer(field, fieldText(values[fieldId]))
    if (normalised !== null) {
        values[fieldId] = normalised
    }
}

/** Age is kept as text. A number is accepted so an older value does not crash validation. */
function fieldText(value: unknown): string {
    if (typeof value === 'string') {
        return value.trim()
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
        return String(value)
    }
    return ''
}

/** The answer as sent. A phone goes in the form the field stores; the API checks it again. */
function answerText(field: BookingFormField): string {
    const raw = fieldText(values[field.id])
    if (field.type === BookingFormFieldType.Phone && raw !== '') {
        return phoneAnswer(field, raw) ?? raw
    }
    return raw
}

function validateField(fieldId: string): boolean {
    const field = props.form.fields.find(item => item.id === fieldId)
    if (field === undefined) {
        return true
    }
    if (!isShown(field)) {
        fieldErrors[field.id] = ''
        return true
    }

    if (field.type === BookingFormFieldType.File) {
        const hasFile = Boolean(uploadIds[field.id] || pendingFiles[field.id])
        if (isRequired(field) && !hasFile) {
            fieldErrors[field.id] = t('bookingPage.errors.required')
            return false
        }
        fieldErrors[field.id] = ''
        return true
    }

    const raw = fieldText(values[field.id])
    if (raw === '') {
        if (isRequired(field)) {
            fieldErrors[field.id] = t('bookingPage.errors.required')
            return false
        }
        fieldErrors[field.id] = ''
        return true
    }

    if (field.type === BookingFormFieldType.Email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
        fieldErrors[field.id] = t('bookingPage.errors.email')
        return false
    }
    if (field.type === BookingFormFieldType.Phone && phoneAnswer(field, raw) === null) {
        // A JP-only field says so, since a valid overseas number is still refused there.
        const japanOnly = field.phoneRegion !== null && field.phoneRegion !== undefined
        fieldErrors[field.id] = t(japanOnly ? 'bookingPage.errors.phoneJapan' : 'bookingPage.errors.phone')
        return false
    }
    if (field.type === BookingFormFieldType.Date && !dateAnswerIsValid(raw, field)) {
        fieldErrors[field.id] = t('bookingPage.errors.date')
        return false
    }
    if (field.type === BookingFormFieldType.Number) {
        const number = Number(raw)
        const belowMin = field.min !== null && field.min !== undefined && number < field.min
        const aboveMax = field.max !== null && field.max !== undefined && number > field.max
        if (!Number.isFinite(number) || belowMin || aboveMax) {
            fieldErrors[field.id] = t('bookingPage.errors.number')
            return false
        }
    }

    fieldErrors[field.id] = ''
    return true
}

function validateLeaving(stepKey: string): boolean {
    let valid = true
    for (const field of props.form.fields) {
        if (field.stepKey !== stepKey) {
            continue
        }
        touched[field.id] = true
        if (!validateField(field.id)) {
            valid = false
        }
    }
    formError.value = valid ? '' : t('bookingPage.errors.form')
    return valid
}

function visibleError(fieldId: string): string | undefined {
    if (!touched[fieldId]) {
        return undefined
    }
    const message = fieldErrors[fieldId]
    return message === undefined || message === '' ? undefined : message
}

function onFileChange(field: BookingFormField, event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    touched[field.id] = true
    uploadIds[field.id] = ''
    if (file === undefined) {
        pendingFiles[field.id] = undefined
        fileNames[field.id] = ''
        validateField(field.id)
        return
    }
    if (field.maxBytes !== null && field.maxBytes !== undefined && file.size > field.maxBytes) {
        fieldErrors[field.id] = t('bookingPage.errors.fileTooLarge')
        pendingFiles[field.id] = undefined
        fileNames[field.id] = ''
        input.value = ''
        return
    }
    pendingFiles[field.id] = file
    fileNames[field.id] = file.name
    validateField(field.id)
}

/** Undefined when every chosen file is uploaded. */
async function uploadPendingFiles(): Promise<BookingRefusal | undefined> {
    for (const field of props.form.fields) {
        if (field.type !== BookingFormFieldType.File) {
            continue
        }
        const file = pendingFiles[field.id]
        if (file === undefined) {
            continue
        }
        const signed = await requestBookingUploadUrl({
            clinicSiteId: clinicKey.value,
            formDefinitionId: props.form.id,
            fieldId: field.id,
            contentType: file.type || 'application/octet-stream',
            fileName: file.name,
            byteSize: file.size
        })
        if (isBookingRefusal(signed)) {
            fieldErrors[field.id] = t('bookingPage.errors.uploadFailed')
            return signed
        }
        const ok = await putBookingFile(signed.uploadUrl, file, signed.headers)
        if (!ok) {
            fieldErrors[field.id] = t('bookingPage.errors.uploadFailed')
            return 'failed'
        }
        uploadIds[field.id] = signed.uploadId
        pendingFiles[field.id] = undefined
    }
    return undefined
}

function refusalMessage(refusal: BookingRefusal, otherwise: string): string {
    if (refusal === 'rateLimited') {
        return t('bookingPage.errors.tooManyRequests')
    }
    if (refusal === 'openRequestLimit') {
        return t('bookingPage.errors.openRequestLimit')
    }
    if (refusal === 'regionUnavailable') {
        return t('bookingPage.errors.regionUnavailable')
    }
    if (refusal === 'smsNotOffered') {
        return t('bookingPage.errors.smsNotOffered')
    }
    if (refusal === 'smsPhoneNotMobile') {
        return t(smsNotMobileMessageKey(props.form.fields.find(item => item.id === PHONE_FIELD_ID)))
    }
    if (refusal === 'smsCodeNotSent') {
        return t('bookingPage.errors.smsCodeNotSent')
    }
    if (refusal === 'smsCodeExpired') {
        return t('bookingPage.errors.smsCodeExpired')
    }
    return otherwise
}

/** Texts a code to the phone answer. True when one was sent and the code box is showing. */
async function sendSmsCode(): Promise<boolean> {
    const asked = { clinicKey: clinicKey.value, phone: fieldText(values[PHONE_FIELD_ID]) }
    const result = await requestBookingSmsCode({
        clinicSiteId: asked.clinicKey,
        phone: asked.phone,
        locale: String(locale.value),
        confirmedInJapan: confirmations.confirmedInJapan
    })
    const form = { clinicKey: clinicKey.value, phone: fieldText(values[PHONE_FIELD_ID]), bySms: bySms.value }
    if (!smsCodeResponseIsCurrent(asked, form)) {
        // The patient changed the phone or turned SMS off meanwhile: this answer is for another number.
        return false
    }
    if (isBookingRefusal(result)) {
        formError.value = refusalMessage(result, t('bookingPage.errors.submitFailed'))
        return false
    }
    smsVerificationId.value = result.verificationId
    smsCodePhone.value = asked.phone
    smsCode.value = ''
    smsCodeError.value = ''
    return true
}

async function resendSmsCode() {
    formError.value = ''
    submitting.value = true
    try {
        await sendSmsCode()
    } finally {
        submitting.value = false
    }
}

/** The SMS step before the request: send a code first, then require six digits. False stops the submit. */
async function smsCodeReady(): Promise<boolean> {
    if (!bySms.value) {
        return true
    }
    if (smsVerificationId.value === '') {
        submitting.value = true
        try {
            await sendSmsCode()
        } finally {
            submitting.value = false
        }
        return false
    }
    if (!/^[0-9０-９]{6}$/.test(smsCode.value.trim())) {
        smsCodeError.value = t('bookingPage.errors.smsCodeRequired')
        return false
    }
    smsCodeError.value = ''
    return true
}

/** A wrong code stays in its box; an expired one asks for a new code. */
function showSmsCodeRefusal(refusal: BookingRefusal): boolean {
    if (refusal === 'smsCodeInvalid') {
        smsCodeError.value = t('bookingPage.errors.smsCodeInvalid')
        return true
    }
    if (refusal === 'smsCodeExpired') {
        clearSmsCode()
        formError.value = t('bookingPage.errors.smsCodeExpired')
        return true
    }
    return false
}

async function onSubmit() {
    formError.value = ''
    let valid = true
    for (const field of props.form.fields) {
        touched[field.id] = true
        if (!validateField(field.id)) {
            valid = false
        }
    }
    if (selectedStart.value === null || selectedStart.value === '') {
        valid = false
        formError.value = t('bookingPage.errors.slot')
        const visitStep = formSteps.value.findIndex(item => item.key === 'visit')
        if (visitStep >= 0) {
            stepIndex.value = visitStep
        }
    }

    if (valid && !confirmationsComplete.value) {
        formError.value = t('bookingPage.errors.confirmations')
        return
    }

    if (!valid) {
        const firstInvalid = props.form.fields.find(field => fieldErrors[field.id])
        const step = formSteps.value.findIndex(item => item.key === firstInvalid?.stepKey)
        if (step >= 0 && formError.value !== t('bookingPage.errors.slot')) {
            stepIndex.value = step
        }
        if (formError.value === '') {
            formError.value = t('bookingPage.errors.form')
        }
        return
    }

    if (!await smsCodeReady()) {
        return
    }

    submitting.value = true
    try {
        const uploadRefusal = await uploadPendingFiles()
        if (uploadRefusal !== undefined) {
            formError.value = refusalMessage(uploadRefusal, t('bookingPage.errors.form'))
            return
        }

        const answers = props.form.fields.map(field => {
            if (field.type === BookingFormFieldType.File) {
                return { fieldId: field.id, uploadId: uploadIds[field.id] ?? null, value: null }
            }
            // A hidden field sends nothing, so an answer left from an earlier choice is not kept.
            return { fieldId: field.id, value: isShown(field) ? answerText(field) : '', uploadId: null }
        })

        if (selectedStart.value === null) {
            formError.value = t('bookingPage.errors.slot')
            return
        }

        // Read before the request: the patient could change the box or the email while it is in flight.
        const sentSmsOptIn = bySms.value
        const sentSmsOnly = sentSmsOptIn && fieldText(values[EMAIL_FIELD_ID]) === ''
        const result = await submitBookingForm({
            clinicSiteId: clinicKey.value,
            formDefinitionId: props.form.id,
            formVersion: props.form.version,
            locale: String(locale.value),
            answers,
            startsAt: selectedStart.value,
            durationMinutes: durationMinutes.value,
            practitionerId: practitionerId.value,
            spokenLanguages: spokenLanguages.value,
            service: props.query.service,
            smsOptIn: sentSmsOptIn,
            ...(sentSmsOptIn ? { smsVerificationId: smsVerificationId.value, smsCode: smsCode.value.trim() } : {}),
            confirmedInJapan: confirmations.confirmedInJapan,
            healthDataConsent: confirmations.healthDataConsent
        })

        if (isBookingRefusal(result)) {
            if (!showSmsCodeRefusal(result)) {
                formError.value = refusalMessage(result, t('bookingPage.errors.submitFailed'))
            }
            return
        }

        makeNonDirty()
        clearSmsCode()
        submitted.value = true
        smsOnly.value = sentSmsOnly
        submissionId.value = result.id
        pendingPayment.value = result.appointmentStatus === BookingAppointmentStatus.PendingPayment
        manageUrl.value = result.manageToken
            ? `${localizedPath('/manage', String(locale.value))}#${result.manageToken}`
            : ''
        if (autofillEnabled.value) {
            clearBookingAutofill(props.form.id, hostname)
        }
    } finally {
        submitting.value = false
    }
}
</script>
