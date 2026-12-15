<template>
    <div class="flex flex-col gap-6">
        <h1
            data-testid="submit-heading"
            class="page-title-sm"
        >
            {{ t('submitPage.heading') }}
        </h1>
        <p
            data-testid="submit-subheading"
            class="text-lg text-primary-text-muted"
        >
            {{ t('submitPage.subheading') }}
        </p>

        <form
            ref="formElement"
            novalidate
            data-testid="submit-form"
            :data-hydrated="formReady || undefined"
            class="card flex flex-col gap-5 p-6"
            @submit.prevent="submitNewSubmission"
        >
            <div
                class="grid grid-cols-1 items-start gap-5"
                :class="{ 'lg:grid-cols-2': showPreview }"
            >
                <div class="flex min-w-0 flex-col gap-5">
                    <SubmissionFacilityPicker
                        v-model:selected="selectedFacility"
                        :invalid="hasVisibleError('facility')"
                        error-id="submit-facility-error"
                    />
                    <div
                        v-if="!selectedFacility"
                        class="flex flex-col gap-4"
                    >
                        <div class="flex items-start gap-3">
                            <input
                                id="submit-online-only"
                                v-model="onlineOnly"
                                data-testid="submit-online-only"
                                type="checkbox"
                                class="mt-0.5 size-5 shrink-0 accent-primary"
                                aria-describedby="submit-online-only-hint"
                            >
                            <div>
                                <label
                                    for="submit-online-only"
                                    class="font-semibold text-primary-text"
                                >
                                    {{ t('submitPage.onlineOnly') }}
                                </label>
                                <p
                                    id="submit-online-only-hint"
                                    class="field-hint mt-1"
                                >
                                    {{ t('submitPage.onlineOnlyHint') }}
                                </p>
                            </div>
                        </div>
                        <div v-if="!onlineOnly">
                            <label
                                for="submit-googlemaps"
                                class="field-label"
                            >
                                {{ t('submitPage.googleMapsNotListed') }}
                            </label>
                            <input
                                id="submit-googlemaps"
                                v-model="location"
                                data-testid="submit-input-googlemaps"
                                type="url"
                                class="field"
                                autocomplete="off"
                                :placeholder="MAPS_LINK_PLACEHOLDER"
                                :aria-invalid="hasVisibleError('googleMapsUrl') ? 'true' : undefined"
                                :aria-describedby="hasVisibleError('googleMapsUrl') ? 'submit-googlemaps-error' : undefined"
                                @blur="initialValidationCheck(location, 'googleMaps')"
                            >
                            <p
                                v-if="hasVisibleError('googleMapsUrl')"
                                id="submit-googlemaps-error"
                                class="field-error"
                            >
                                {{ t('submitPage.googleMapsValidation') }}
                            </p>
                        </div>
                        <template v-else>
                            <div>
                                <label
                                    for="submit-online-website"
                                    class="field-label"
                                >
                                    {{ t('submitPage.onlineWebsite') }}
                                </label>
                                <input
                                    id="submit-online-website"
                                    v-model="onlineWebsite"
                                    data-testid="submit-input-online-website"
                                    type="url"
                                    class="field"
                                    autocomplete="off"
                                    placeholder="https://"
                                    :aria-invalid="hasVisibleError('onlineWebsite') ? 'true' : undefined"
                                    :aria-describedby="onlineWebsiteErrorId"
                                    @blur="initialValidationCheck(onlineWebsite, 'onlineWebsite')"
                                >
                                <p
                                    v-if="hasVisibleError('onlineWebsite')"
                                    id="submit-online-website-error"
                                    data-testid="submit-online-website-error"
                                    class="field-error"
                                >
                                    {{ t('submitPage.onlineWebsiteValidation') }}
                                </p>
                            </div>
                            <div>
                                <div class="flex items-start gap-3">
                                    <input
                                        id="submit-online-in-japan"
                                        v-model="onlineInJapan"
                                        data-testid="submit-online-in-japan"
                                        type="checkbox"
                                        class="mt-0.5 size-5 shrink-0 accent-primary"
                                        :aria-invalid="hasVisibleError('onlineInJapan') ? 'true' : undefined"
                                        :aria-describedby="onlineInJapanErrorId"
                                    >
                                    <label
                                        for="submit-online-in-japan"
                                        class="text-primary-text"
                                    >
                                        {{ t('submitPage.onlineInJapan') }}
                                    </label>
                                </div>
                                <p
                                    v-if="hasVisibleError('onlineInJapan')"
                                    id="submit-online-in-japan-error"
                                    data-testid="submit-online-in-japan-error"
                                    role="alert"
                                    class="field-error"
                                >
                                    {{ t('submitPage.onlineInJapanValidation') }}
                                </p>
                            </div>
                        </template>
                    </div>
                    <p
                        v-if="hasVisibleError('facility')"
                        id="submit-facility-error"
                        data-testid="submit-facility-error"
                        class="field-error mt-0"
                    >
                        {{ t('submitPage.facilityValidation') }}
                    </p>

                    <fieldset class="m-0 min-w-0 border-0 p-0">
                        <legend class="field-label">
                            {{ t('submitPage.healthcareProfessionalName') }}
                        </legend>
                        <div class="grid grid-cols-1 gap-3 landscape:grid-cols-2">
                            <div>
                                <label
                                    for="submit-lastname"
                                    class="sr-only"
                                >{{ t('submitPage.lastName') }}</label>
                                <input
                                    id="submit-lastname"
                                    v-model="lastName"
                                    data-testid="submit-input-lastname"
                                    type="text"
                                    class="field"
                                    maxlength="30"
                                    :placeholder="t('submitPage.lastName')"
                                    :aria-invalid="hasVisibleError('lastName') ? 'true' : undefined"
                                    :aria-describedby="hasVisibleError('lastName') ? 'submit-lastname-error' : undefined"
                                    @blur="initialValidationCheck(lastName, 'lastName')"
                                >
                                <p
                                    v-if="hasVisibleError('lastName')"
                                    id="submit-lastname-error"
                                    class="field-error"
                                >
                                    {{ t('submitPage.lastNameValidation') }}
                                </p>
                            </div>
                            <div>
                                <label
                                    for="submit-firstname"
                                    class="sr-only"
                                >{{ t('submitPage.firstName') }}</label>
                                <input
                                    id="submit-firstname"
                                    v-model="firstName"
                                    data-testid="submit-input-firstname"
                                    type="text"
                                    class="field"
                                    maxlength="30"
                                    :placeholder="t('submitPage.firstName')"
                                    :aria-invalid="hasVisibleError('firstName') ? 'true' : undefined"
                                    :aria-describedby="hasVisibleError('firstName') ? 'submit-firstname-error' : undefined"
                                    @blur="initialValidationCheck(firstName, 'firstName')"
                                >
                                <p
                                    v-if="hasVisibleError('firstName')"
                                    id="submit-firstname-error"
                                    class="field-error"
                                >
                                    {{ t('submitPage.firstNameValidation') }}
                                </p>
                            </div>
                        </div>
                    </fieldset>

                    <fieldset class="m-0 min-w-0 border-0 p-0">
                        <legend class="field-label">
                            {{ t('submitPage.spokenLanguages') }}
                        </legend>
                        <p
                            id="submit-languages-hint"
                            class="field-hint mb-2"
                        >
                            {{ t('submitPage.spokenLanguagesHint') }}
                        </p>
                        <div
                            class="mb-2 flex flex-wrap gap-2"
                            aria-describedby="submit-languages-hint"
                        >
                            <span
                                class="chip chip-primary"
                                data-testid="submit-language-ja"
                            >
                                {{ japaneseLabel }}
                            </span>
                            <span
                                v-for="code in extraLanguages"
                                :key="code"
                                class="chip gap-2"
                            >
                                {{ languageLabel(code) }}
                                <button
                                    type="button"
                                    class="text-primary-text-muted"
                                    :aria-label="t('submitPage.removeLanguage', { language: languageLabel(code) })"
                                    @click="removeLanguage(code)"
                                >
                                    ×
                                </button>
                            </span>
                        </div>
                        <label
                            for="submit-add-language"
                            class="sr-only"
                        >{{ t('submitPage.addLanguage') }}</label>
                        <select
                            id="submit-add-language"
                            v-model="languageToAdd"
                            data-testid="submit-add-language"
                            class="field"
                            :aria-invalid="hasVisibleError('spokenLanguages') ? 'true' : undefined"
                            :aria-describedby="hasVisibleError('spokenLanguages') ? 'submit-languages-error' : undefined"
                            @change="addLanguage"
                        >
                            <option value="">
                                {{ t('submitPage.addLanguage') }}
                            </option>
                            <option
                                v-for="languageOption in languagesAvailableToAdd"
                                :key="languageOption.code"
                                :value="languageOption.code"
                            >
                                {{ languageOption.label }}
                            </option>
                        </select>
                        <p
                            v-if="hasVisibleError('spokenLanguages')"
                            id="submit-languages-error"
                            class="field-error"
                        >
                            {{ t('submitPage.spokenLanguageValidation') }}
                        </p>
                    </fieldset>

                    <div>
                        <label
                            for="submit-notes"
                            class="field-label"
                        >
                            {{ t('submitPage.otherNotes') }}
                            <span class="font-normal text-primary-text-muted">({{ t('submitPage.optional') }})</span>
                        </label>
                        <textarea
                            id="submit-notes"
                            v-model="otherNotes"
                            data-testid="submit-input-notes"
                            class="field field-textarea"
                            maxlength="300"
                            aria-describedby="submit-notes-hint"
                        />
                        <p
                            id="submit-notes-hint"
                            class="field-hint"
                        >
                            {{ otherNotes.length }}/300
                        </p>
                    </div>
                </div>
                <div
                    v-if="showPreview"
                    data-testid="submit-preview"
                    class="flex flex-col gap-3 self-start rounded-lg border border-accent-bg p-4 lg:sticky lg:top-6"
                >
                    <h2 class="text-base font-semibold text-primary-text">
                        {{ t('submitPage.previewHeading') }}
                    </h2>
                    <ExistingFacilityNotice
                        v-if="existingFacility"
                        :facility="existingFacility"
                        test-id="submit-existing-place"
                        show-contact
                    >
                        <button
                            type="button"
                            class="btn btn-secondary btn-sm w-fit"
                            data-testid="submit-use-existing-place"
                            @click="useExistingFacility"
                        >
                            {{ t('submitPage.existingPlaceUse') }}
                        </button>
                    </ExistingFacilityNotice>
                    <div
                        v-if="mapsLinkIsValid && (placeLabel || placeAddress || mapsPlaceLoading)"
                        data-testid="submit-place-card"
                        class="flex flex-col gap-1"
                    >
                        <p
                            v-if="placeLabel"
                            data-testid="submit-place-name"
                            class="text-base font-semibold text-primary-text"
                        >
                            {{ placeLabel }}
                        </p>
                        <p
                            v-if="placeCategory"
                            data-testid="submit-place-category"
                            class="text-sm text-primary-text-muted"
                        >
                            <span class="sr-only">{{ t('submitPage.previewCategory') }}</span>
                            {{ placeCategory }}
                        </p>
                        <p
                            v-if="placeAddress"
                            data-testid="submit-place-address"
                            class="text-sm text-primary-text"
                        >
                            <span class="sr-only">{{ t('submitPage.previewAddress') }}</span>
                            {{ placeAddress }}
                        </p>
                        <p
                            v-else-if="mapsPlaceLoading"
                            class="text-sm text-primary-text-muted"
                        >
                            {{ t('submitPage.previewLookingUp') }}
                        </p>
                        <p
                            v-if="placeAddress"
                            class="text-xs text-primary-text-muted"
                        >
                            Google
                        </p>
                    </div>
                    <dl class="grid gap-3 text-sm">
                        <div v-if="submittedFacilityLabel">
                            <dt class="font-semibold text-primary-text">
                                {{ t('submitPage.previewFacility') }}
                            </dt>
                            <dd
                                data-testid="submit-preview-facility"
                                class="text-primary-text-muted"
                            >
                                {{ submittedFacilityLabel }}
                            </dd>
                        </div>
                        <div v-if="onlineWebsiteIsValid">
                            <dt class="font-semibold text-primary-text">
                                {{ t('submitPage.previewOnlineClinic') }}
                            </dt>
                            <dd>
                                <a
                                    data-testid="submit-preview-online-website"
                                    :href="onlineWebsite.trim()"
                                    class="break-all text-primary"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >{{ onlineWebsite.trim() }}</a>
                            </dd>
                        </div>
                        <div v-if="mapsLinkIsValid">
                            <dt class="font-semibold text-primary-text">
                                {{ t('submitPage.previewLocation') }}
                            </dt>
                            <dd>
                                <a
                                    :href="location.trim()"
                                    class="text-primary"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >{{ t('submitPage.previewOpenMap') }}
                                    <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span></a>
                            </dd>
                        </div>
                        <div v-if="submittedName">
                            <dt class="font-semibold text-primary-text">
                                {{ t('submitPage.previewName') }}
                            </dt>
                            <dd class="text-primary-text-muted">
                                {{ submittedName }}
                            </dd>
                        </div>
                        <div>
                            <dt class="font-semibold text-primary-text">
                                {{ t('submitPage.previewLanguages') }}
                            </dt>
                            <dd class="text-primary-text-muted">
                                {{ submittedLanguageLabels }}
                            </dd>
                        </div>
                        <div v-if="otherNotes.trim()">
                            <dt class="font-semibold text-primary-text">
                                {{ t('submitPage.previewNotes') }}
                            </dt>
                            <dd class="whitespace-pre-wrap text-primary-text-muted">
                                {{ otherNotes.trim() }}
                            </dd>
                        </div>
                    </dl>
                </div>
            </div>

            <p
                v-if="existingFacilityLimited"
                id="submit-existing-place-limited"
                data-testid="submit-existing-place-limited"
                role="alert"
                class="field-error"
            >
                {{ t('submitPage.existingPlaceCheckLimited') }}
            </p>
            <button
                type="submit"
                data-testid="submit-submitbutton"
                :aria-busy="isSubmitting"
                class="btn btn-primary w-full"
                :disabled="isSubmitting || Boolean(existingFacility) || existingFacilityPending || existingFacilityLimited"
                :aria-describedby="submitDescribedBy"
            >
                <ButtonSpinner v-if="isSubmitting" />
                {{ t('submitPage.submitButton') }}
            </button>
        </form>
    </div>
</template>

<script lang="ts" setup>
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import * as validations from '@findadoc/web-base/utils/formValidations'
import { useSubmissionStore } from '~/stores/submissionStore'
import { Locale, type MutationCreateSubmissionArgs } from '@findadoc/graphql'
import { useLocaleStore } from '@findadoc/web-base/stores/localeStore'
import { spokenLanguageLabel } from '@findadoc/web-base/utils/languageName'
import { handleServerErrorMessaging } from '@findadoc/web-base/composables/handleServerErrorMessaging'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import {
    FacilityMatchCheckLimitedError,
    fetchFacilityMatchingMapsUrl,
    type ExistingFacilityMatch
} from '@findadoc/web-base/utils/existingFacility'
import SubmissionFacilityPicker from '~/components/submission/SubmissionFacilityPicker.vue'
import { useUmami } from '~/composables/useUmamiTracking'
import { fetchMapsPlaceDetails } from '@findadoc/web-base/utils/mapsPlaceDetails'

const toast = useAppToast()
const { t, te, locale } = useI18n()
const { track } = useUmami()

const submissionStore = useSubmissionStore()
const localeStore = useLocaleStore()

const location = ref('')
const selectedFacility = ref<ExistingFacilityMatch | null>(null)
const onlineOnly = ref(false)
const onlineWebsite = ref('')
const onlineInJapan = ref(false)
const firstName = ref('')
const lastName = ref('')
const extraLanguages = ref<Locale[]>([])
const languageToAdd = ref('')
const otherNotes = ref('')
const isSubmitting = ref(false)
const formReady = ref(false)

/** A Maps share link, so the field does not read as a street address. Not translated: it is a URL. */
const MAPS_LINK_PLACEHOLDER = 'https://maps.app.goo.gl/…'
const formElement = ref<HTMLFormElement | null>(null)

const japaneseLabel = computed(() => languageLabel(Locale.JaJp))
const languagesAvailableToAdd = computed(() => {
    const collator = new Intl.Collator(String(locale.value), { sensitivity: 'base' })
    return localeStore.localeDisplayOptions
        .filter(option => option.code !== Locale.JaJp && !extraLanguages.value.includes(option.code as Locale))
        .map(option => ({ code: option.code, label: languageLabel(option.code) }))
        .sort((left, right) => collator.compare(left.label, right.label))
})
const namesOnlineClinic = computed(() => !selectedFacility.value && onlineOnly.value)
const mapsLinkIsValid = computed(() =>
    !selectedFacility.value && !onlineOnly.value && validations.validateGoogleMapsUrlInput(location.value))
const onlineWebsiteIsValid = computed(() =>
    namesOnlineClinic.value && validations.validateOnlineClinicWebsite(onlineWebsite.value))
const submittedFacilityLabel = computed(() => {
    const facility = selectedFacility.value
    if (facility) {
        return (isJapaneseLocale(locale.value) ? facility.nameJa : facility.nameEn) || facility.nameEn || facility.nameJa
    }
    // A Maps link's name shows on the place card from Places. It is not sent or stored (places-storage.md).
    return ''
})
const showPreview = computed(() =>
    mapsLinkIsValid.value || onlineWebsiteIsValid.value || Boolean(submittedFacilityLabel.value))
const mapsPlace = ref<validations.MapsPlacePreview | null>(null)
const mapsPlaceLoading = ref(false)
const PLACE_LOOKUP_LIMIT = 8
const PLACE_LOOKUP_DELAY_MS = 800
let mapsPlaceRequest = 0
let mapsPlaceLookups = 0
let lastLookupKey = ''
let mapsPlaceTimer: ReturnType<typeof setTimeout> | undefined
const placeLabel = computed(() => mapsPlace.value?.name ?? null)
const placeAddress = computed(() => mapsPlace.value?.address ?? null)
const placeCategory = computed(() => mapsPlace.value?.category ?? null)
const existingFacility = ref<ExistingFacilityMatch | null>(null)
let existingFacilityRequest = 0
/** True while a Maps link waits for its existing-clinic check, so a listed clinic cannot be submitted as new. */
const existingFacilityPending = ref(false)
/** True when the API refused the check for this connection; Submit waits rather than treat it as no match. */
const existingFacilityLimited = ref(false)
const submitDescribedBy = computed(() => {
    if (existingFacility.value) return 'submit-existing-place'
    return existingFacilityLimited.value ? 'submit-existing-place-limited' : undefined
})
const submittedName = computed(() => validations.submittedProfessionalName(firstName.value, lastName.value))
const submittedLanguageLabels = computed(() =>
    [Locale.JaJp, ...extraLanguages.value].map(code => languageLabel(code)).join(', '))

/** The language's name in the page's language, not the English table in the locale store. */
function languageLabel(code: string): string {
    return spokenLanguageLabel(code, String(locale.value))
}

function addLanguage() {
    const code = languageToAdd.value as Locale
    languageToAdd.value = ''
    if (!code || code === Locale.JaJp || extraLanguages.value.includes(code)) return
    extraLanguages.value = [...extraLanguages.value, code]
    void initialValidationCheck('', 'spokenLanguages')
}

function removeLanguage(code: Locale) {
    if (code === Locale.JaJp) return
    extraLanguages.value = extraLanguages.value.filter(language => language !== code)
    void initialValidationCheck('', 'spokenLanguages')
}

const validationCheckedPreviously = {
    facility: ref(false),
    googleMapsUrl: ref(false),
    onlineWebsite: ref(false),
    onlineInJapan: ref(false),
    lastName: ref(false),
    firstName: ref(false),
    spokenLanguages: ref(false)
}

const isValidInput = {
    facility: ref(true),
    googleMapsUrl: ref(true),
    onlineWebsite: ref(true),
    onlineInJapan: ref(true),
    lastName: ref(true),
    firstName: ref(true),
    spokenLanguages: ref(false)
}

type ValidatedField = keyof typeof isValidInput

/*
 * An error is only shown once the field has been blurred/changed or a submit was attempted.
 * The page is prerendered, so anything shown on first render would flash on every visit.
 */
const hasVisibleError = (field: ValidatedField) =>
    validationCheckedPreviously[field].value && !isValidInput[field].value

const onlineWebsiteErrorId = computed(() =>
    hasVisibleError('onlineWebsite') ? 'submit-online-website-error' : undefined)
const onlineInJapanErrorId = computed(() =>
    hasVisibleError('onlineInJapan') ? 'submit-online-in-japan-error' : undefined)

/** Without a directory facility the Maps link is the facility, so a typed link must be a Maps link. */
const mapsLinkIsAcceptable = () =>
    Boolean(selectedFacility.value) || onlineOnly.value || location.value.trim() === ''
    || validations.validateGoogleMapsUrlInput(location.value)

/** An online-only clinic is named by its https website, and only one run from Japan is listed. */
const onlineWebsiteIsAcceptable = () =>
    !namesOnlineClinic.value || validations.validateOnlineClinicWebsite(onlineWebsite.value)
const onlineInJapanIsAcceptable = () => !namesOnlineClinic.value || onlineInJapan.value

/** The doctor's facility: one of ours, a Maps link, or an online clinic, whose website is checked on its own. */
const facilityIsNamed = () =>
    Boolean(selectedFacility.value) || onlineOnly.value || validations.validateGoogleMapsUrlInput(location.value)

const validateFields = () => {
    validationCheckedPreviously.facility.value = true
    isValidInput.facility.value = facilityIsNamed()
    validationCheckedPreviously.googleMapsUrl.value = true
    isValidInput.googleMapsUrl.value = mapsLinkIsAcceptable()
    validationCheckedPreviously.onlineWebsite.value = true
    isValidInput.onlineWebsite.value = onlineWebsiteIsAcceptable()
    validationCheckedPreviously.onlineInJapan.value = true
    isValidInput.onlineInJapan.value = onlineInJapanIsAcceptable()
    validationCheckedPreviously.lastName.value = true
    isValidInput.lastName.value = validations.validateUserSubmittedLastName(lastName.value)
    validationCheckedPreviously.firstName.value = true
    isValidInput.firstName.value = validations.validateUserSubmittedFirstName(firstName.value)
    validationCheckedPreviously.spokenLanguages.value = true
    isValidInput.spokenLanguages.value = validations.validateSubmittedSpokenLanguages(extraLanguages.value)

    return Object.values(isValidInput).every(valid => valid.value)
}

async function submitNewSubmission() {
    if (isSubmitting.value || existingFacilityPending.value || existingFacilityLimited.value
      || (existingFacility.value && !selectedFacility.value)) return

    const isValid = validateFields()
    if (!isValid) {
        track('Submit rejected', { reason: 'validation' })
        await focusFirstInvalidField()
        return
    }

    const spokenLanguages = [Locale.JaJp, ...extraLanguages.value]

    const facility = selectedFacility.value
    const website = namesOnlineClinic.value ? onlineWebsite.value.trim() : ''
    const mapsUrl = facility || website ? '' : location.value.trim()
    const newSubmission: MutationCreateSubmissionArgs
        = { input: {
            ...(mapsUrl ? { googleMapsUrl: mapsUrl } : {}),
            ...(facility ? { facilityId: facility.id } : {}),
            ...(website ? { onlineClinicWebsite: website } : {}),
            healthcareProfessionalName: submittedName.value,
            spokenLanguages: spokenLanguages,
            notes: otherNotes.value
        } }

    isSubmitting.value = true
    try {
        const response = await submissionStore.createNewSubmission(newSubmission)
        // This is used in the component and not graphQL call as it is user messaging and needs the mounted toast library
        if (response?.hasErrors || response?.errors?.length) {
            handleServerErrorMessaging(response.errors ?? [], toast, t, te)
            track('Submit rejected', { reason: 'server' })
            return
        }

        track('Submit completed')
        submissionStore.submissionCompleted = true
        toast.success(t('submitPage.submissionSuccessful'))
    } finally {
        isSubmitting.value = false
    }
}

/** After a refused submit, focus the first invalid field; its error is read through aria-describedby. */
async function focusFirstInvalidField() {
    await nextTick()
    formElement.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

function resetForm() {
    submissionStore.submissionCompleted = false
    location.value = ''
    selectedFacility.value = null
    onlineOnly.value = false
    onlineWebsite.value = ''
    onlineInJapan.value = false
    firstName.value = ''
    lastName.value = ''
    extraLanguages.value = []
    languageToAdd.value = ''
    otherNotes.value = ''
}

// nextTick is used to ensure that the model value is updated before doing the validation check
const initialValidationCheck = async (inputValue: string, field: string) => {
    switch (field) {
        case 'googleMaps':
            validationCheckedPreviously.googleMapsUrl.value = true
            await nextTick()
            isValidInput.googleMapsUrl.value = mapsLinkIsAcceptable()
            break
        case 'onlineWebsite':
            validationCheckedPreviously.onlineWebsite.value = true
            await nextTick()
            isValidInput.onlineWebsite.value = onlineWebsiteIsAcceptable()
            break
        case 'lastName':
            validationCheckedPreviously.lastName.value = true
            await nextTick()
            isValidInput.lastName.value = validations.validateUserSubmittedLastName(inputValue)
            break
        case 'firstName':
            validationCheckedPreviously.firstName.value = true
            await nextTick()
            isValidInput.firstName.value = validations.validateUserSubmittedFirstName(inputValue)
            break
        case 'spokenLanguages':
            validationCheckedPreviously.spokenLanguages.value = true
            await nextTick()
            isValidInput.spokenLanguages.value = validations.validateSubmittedSpokenLanguages(extraLanguages.value)
            break
    }
}

watch(() => location.value, newValue => {
    if (validationCheckedPreviously.googleMapsUrl.value) {
        isValidInput.googleMapsUrl.value = mapsLinkIsAcceptable()
    }
    scheduleMapsPlace(newValue)
})
watch([selectedFacility, location, onlineOnly, onlineWebsite], () => {
    if (validationCheckedPreviously.facility.value) {
        isValidInput.facility.value = facilityIsNamed()
    }
    if (validationCheckedPreviously.onlineWebsite.value) {
        isValidInput.onlineWebsite.value = onlineWebsiteIsAcceptable()
    }
})
watch([selectedFacility, onlineOnly, onlineInJapan], () => {
    if (validationCheckedPreviously.onlineInJapan.value) {
        isValidInput.onlineInJapan.value = onlineInJapanIsAcceptable()
    }
})
watch(selectedFacility, facility => {
    // A picked facility replaces the Maps link and the online clinic, so neither is sent or checked.
    if (facility) {
        location.value = ''
        onlineOnly.value = false
        isValidInput.googleMapsUrl.value = true
    }
})
watch(onlineOnly, online => {
    // An online clinic has no Maps link, so a typed link is dropped along with its preview and match.
    if (online) {
        location.value = ''
        isValidInput.googleMapsUrl.value = true
    }
})

/** The Maps link already matches one of our facilities, so the doctor is added there. */
function useExistingFacility() {
    const match = existingFacility.value
    if (!match) return
    selectedFacility.value = match
}

async function lookupExistingFacility(url: string | null) {
    const request = ++existingFacilityRequest
    existingFacilityLimited.value = false
    if (!url || !validations.validateGoogleMapsUrlInput(url)) {
        existingFacility.value = null
        existingFacilityPending.value = false
        return
    }

    try {
        const match = await fetchFacilityMatchingMapsUrl(url)
        if (request !== existingFacilityRequest) return
        existingFacility.value = match
    } catch (error) {
        if (request !== existingFacilityRequest) return
        existingFacility.value = null
        // A refused check is not "no match": Submit waits until the visitor picks the clinic or tries later.
        if (error instanceof FacilityMatchCheckLimitedError) {
            existingFacilityLimited.value = true
            return
        }
        // A failed check must not block the form for good. The moderator still sees a match.
        console.error('Checking for an existing clinic failed', error)
    } finally {
        if (request === existingFacilityRequest) existingFacilityPending.value = false
    }
}

function placeLookupKey(url: string): string {
    return `${isJapaneseLocale(locale.value) ? 'ja' : 'en'}:${url}`
}

function scheduleMapsPlace(value: string) {
    if (mapsPlaceTimer) clearTimeout(mapsPlaceTimer)
    const trimmed = value.trim()
    const parsed = validations.parseMapsPlace(trimmed)
    if (!parsed) {
        mapsPlace.value = null
        mapsPlaceLoading.value = false
        lastLookupKey = ''
        void lookupExistingFacility(null)
        return
    }

    const lookupKey = placeLookupKey(trimmed)
    if (lookupKey === lastLookupKey && mapsPlace.value) {
        mapsPlaceLoading.value = false
        // Back to a link already read: a link typed in between cleared its match, so check it again.
        if (!existingFacility.value) {
            existingFacilityPending.value = true
            void lookupExistingFacility(trimmed)
        }
        return
    }

    mapsPlace.value = parsed
    // A new link: the old link's match must not stay selectable while this one is checked.
    existingFacilityRequest++
    existingFacility.value = null
    existingFacilityLimited.value = false
    existingFacilityPending.value = true
    const canLookUp = Boolean(parsed.name || parsed.placeId || validations.isResolvableShortMapsUrl(trimmed))
      && mapsPlaceLookups < PLACE_LOOKUP_LIMIT
    mapsPlaceLoading.value = canLookUp
    const request = ++mapsPlaceRequest
    mapsPlaceTimer = setTimeout(() => {
        void lookupExistingFacility(trimmed)
        if (canLookUp) void loadMapsPlace(trimmed, parsed, request)
    }, PLACE_LOOKUP_DELAY_MS)
}

async function loadMapsPlace(url: string, parsed: validations.MapsPlacePreview, request: number) {
    const lookupKey = placeLookupKey(url)
    try {
        const place = parsed
        if (mapsPlaceLookups >= PLACE_LOOKUP_LIMIT) return
        mapsPlaceLookups += 1
        // The site is static, so a short share link is opened by the API's mapsPlacePreview, not here.
        const details = await fetchMapsPlaceDetails(
            url,
            isJapaneseLocale(locale.value) ? 'ja' : 'en'
        )
        if (request !== mapsPlaceRequest) return
        lastLookupKey = lookupKey
        if (!details) return
        mapsPlace.value = {
            ...place,
            name: details.name ?? place.name,
            placeId: details.placeId ?? place.placeId,
            address: details.address,
            category: details.category
        }
    } catch (error) {
        if (request !== mapsPlaceRequest) return
        console.error('Reading a Maps link failed', error)
    } finally {
        if (request === mapsPlaceRequest) mapsPlaceLoading.value = false
    }
}

watch(locale, () => {
    if (location.value.trim()) scheduleMapsPlace(location.value)
})
watch(() => lastName.value, newValue => {
    if (validationCheckedPreviously.lastName.value) {
        isValidInput.lastName.value = validations.validateUserSubmittedLastName(newValue)
    }
})
watch(() => firstName.value, newValue => {
    if (validationCheckedPreviously.firstName.value) {
        isValidInput.firstName.value = validations.validateUserSubmittedFirstName(newValue)
    }
})
watch(extraLanguages, () => {
    if (validationCheckedPreviously.spokenLanguages.value) {
        isValidInput.spokenLanguages.value = validations.validateSubmittedSpokenLanguages(extraLanguages.value)
    }
}, { deep: true })

onUnmounted(() => {
    if (mapsPlaceTimer) clearTimeout(mapsPlaceTimer)
})

onMounted(() => {
    resetForm()
    formReady.value = true
})
</script>
