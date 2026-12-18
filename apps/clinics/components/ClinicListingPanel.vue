<template>
    <div
        class="flex flex-col gap-6"
        data-testid="clinic-listing-panel"
    >
        <p
            v-if="loadError"
            class="field-error"
            role="alert"
        >
            {{ t('clinicDashboard.loadError') }}
        </p>

        <template v-else-if="draft !== null && facility !== null">
            <section class="card flex flex-col gap-5 p-5 shadow-card landscape:p-6">
                <div class="flex flex-col gap-1">
                    <h2 class="text-xl font-bold tracking-tight text-primary-text">
                        {{ t('listing.live.heading') }}
                    </h2>
                    <p class="text-sm text-primary-text-muted">
                        {{ isOwner ? t('listing.live.help') : t('listing.live.staffHelp') }}
                    </p>
                </div>

                <form
                    class="flex flex-col gap-6"
                    data-testid="listing-live-form"
                    @submit.prevent="save"
                >
                    <div class="grid gap-4 landscape:grid-cols-3">
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.fields.phone') }}</span>
                            <input
                                v-model="draft.phone"
                                type="tel"
                                class="field"
                                required
                                maxlength="32"
                                autocomplete="tel"
                                :disabled="!isOwner"
                                data-testid="listing-phone"
                            >
                        </label>
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.fields.website') }}</span>
                            <input
                                v-model="draft.website"
                                type="url"
                                class="field"
                                maxlength="2048"
                                placeholder="https://"
                                :disabled="!isOwner"
                                data-testid="listing-website"
                            >
                        </label>
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.fields.email') }}</span>
                            <input
                                v-model="draft.email"
                                type="email"
                                class="field"
                                maxlength="254"
                                :disabled="!isOwner"
                                data-testid="listing-email"
                            >
                            <span class="field-hint">{{ t('listing.fields.emailHint') }}</span>
                        </label>
                    </div>

                    <ListingChecklist
                        v-model="draft.supportedLanguages"
                        :legend="t('listing.fields.languages')"
                        :hint="t('listing.fields.languagesHint')"
                        :options="languageOptions"
                        :disabled="!isOwner"
                        test-id="listing-language"
                    />

                    <ListingHoursField
                        ref="hoursField"
                        v-model="draft.openingHours"
                        :disabled="!isOwner"
                    />

                    <ListingPaymentField
                        v-model="draft.paymentOptions"
                        :disabled="!isOwner"
                    />

                    <ListingChecklist
                        v-model="draft.careServices"
                        :legend="t('listing.fields.careServices')"
                        :hint="t('listing.fields.careServicesHint')"
                        :options="careServiceOptions"
                        :disabled="!isOwner"
                        test-id="listing-care-service"
                    />

                    <fieldset class="flex flex-col gap-2">
                        <legend class="field-label">
                            {{ t('listing.fields.note') }}
                        </legend>
                        <p class="field-hint">
                            {{ t('listing.fields.noteHint') }}
                        </p>
                        <div class="grid gap-3 landscape:grid-cols-2">
                            <label class="flex flex-col">
                                <span class="text-sm text-primary-text-muted">{{ t('listing.fields.inEnglish') }}</span>
                                <textarea
                                    v-model="draft.additionalInfoEn"
                                    class="field field-textarea"
                                    rows="3"
                                    maxlength="500"
                                    :disabled="!isOwner"
                                    data-testid="listing-note-en"
                                />
                            </label>
                            <label class="flex flex-col">
                                <span class="text-sm text-primary-text-muted">{{ t('listing.fields.inJapanese') }}</span>
                                <textarea
                                    v-model="draft.additionalInfoJa"
                                    class="field field-textarea"
                                    rows="3"
                                    maxlength="500"
                                    lang="ja"
                                    :disabled="!isOwner"
                                    data-testid="listing-note-ja"
                                />
                            </label>
                        </div>
                        <p
                            v-if="noteProblem"
                            class="field-error"
                            role="alert"
                        >
                            {{ t('listing.fields.noteBothLanguages') }}
                        </p>
                    </fieldset>

                    <div
                        v-if="isOwner"
                        class="flex flex-wrap items-center gap-3 border-t border-accent-bg pt-4"
                    >
                        <button
                            type="submit"
                            class="btn btn-primary min-w-32"
                            :disabled="saving || noteProblem || hoursProblem"
                            :aria-busy="saving"
                            data-testid="listing-save"
                        >
                            <ButtonSpinner v-if="saving" />
                            {{ t('listing.live.save') }}
                        </button>
                        <span class="text-sm text-primary-text-muted">{{ t('listing.live.afterSave') }}</span>
                    </div>
                </form>
            </section>

            <ClinicListingChangeRequest
                :facility="facility"
                :listing="listing"
                @changed="emit('changed')"
            />
        </template>

        <p
            v-else
            class="text-primary-text-muted"
        >
            {{ t('clinicDashboard.loading') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
    ClinicMemberRole,
    type CareService,
    type Facility,
    type Locale,
    type ManagedListing,
    type OpeningHours,
    type PaymentOption
} from '@findadoc/graphql'
import { CARE_SERVICES } from '@findadoc/utils'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { CARE_SERVICE_LABEL_KEYS } from '@findadoc/web-base/utils/careServices'
import { correctionLanguageOptions } from '@findadoc/web-base/utils/facilityCorrection'
import { languageName } from '@findadoc/web-base/utils/languageName'
import { openingHoursInput } from '@findadoc/web-base/utils/openingHours'
import { paymentOptionsInput } from '@findadoc/web-base/utils/paymentOptions'
import ClinicListingChangeRequest from '~/components/ClinicListingChangeRequest.vue'
import ListingChecklist from '~/components/listing/ListingChecklist.vue'
import ListingHoursField from '~/components/listing/ListingHoursField.vue'
import ListingPaymentField from '~/components/listing/ListingPaymentField.vue'
import { listingErrorMessage } from '~/utils/listingErrors'
import { fetchFacility, updateManagedListing } from '~/utils/listingQuery'

/**
 * The clinic's directory listing. The owner changes the everyday fields at once; names, address,
 * and the map pin go to a moderator (ClinicListingChangeRequest). Staff see the listing only.
 */
const props = defineProps<{ listing: ManagedListing }>()
const emit = defineEmits<{ changed: [] }>()

const { t, locale } = useI18n()
const toast = useAppToast()

type ListingDraft = {
    phone: string
    website: string
    email: string
    supportedLanguages: Locale[]
    careServices: CareService[]
    paymentOptions: PaymentOption[]
    openingHours: OpeningHours[]
    additionalInfoEn: string
    additionalInfoJa: string
}

const facility = ref<Facility | null>(null)
const draft = ref<ListingDraft | null>(null)
const loadError = ref(false)
const saving = ref(false)
const hoursField = ref<{ problem: boolean } | null>(null)

const isOwner = computed(() => props.listing.role === ClinicMemberRole.Owner)
const languageOptions = computed(() => correctionLanguageOptions(draft.value?.supportedLanguages ?? [])
    .map(code => ({ value: code, label: languageName(code, locale.value) })))
const careServiceOptions = computed(() => CARE_SERVICES
    .map(service => ({ value: service, label: t(CARE_SERVICE_LABEL_KEYS[service]) })))
const noteProblem = computed(() => draft.value !== null
  && (draft.value.additionalInfoEn.trim() === '') !== (draft.value.additionalInfoJa.trim() === ''))
const hoursProblem = computed(() => hoursField.value?.problem === true)

function draftFrom(loaded: Facility): ListingDraft {
    return {
        phone: loaded.contact.phone,
        website: loaded.contact.website ?? '',
        email: loaded.contact.email ?? '',
        supportedLanguages: [...(loaded.supportedLanguages ?? [])],
        careServices: [...(loaded.careServices ?? [])],
        paymentOptions: (loaded.paymentOptions ?? []).map(option => ({ ...option })),
        openingHours: (loaded.openingHours ?? []).map(block => ({ ...block })),
        additionalInfoEn: loaded.additionalInfoEn ?? '',
        additionalInfoJa: loaded.additionalInfoJa ?? ''
    }
}

async function load(): Promise<void> {
    const loaded = await fetchFacility(props.listing.facilityId)
    loadError.value = loaded === null
    facility.value = loaded
    draft.value = loaded === null ? null : draftFrom(loaded)
}

async function save(): Promise<void> {
    if (draft.value === null || saving.value) {
        return
    }
    saving.value = true
    const result = await updateManagedListing({
        facilityId: props.listing.facilityId,
        phone: draft.value.phone.trim(),
        website: draft.value.website.trim(),
        email: draft.value.email.trim(),
        supportedLanguages: draft.value.supportedLanguages,
        careServices: draft.value.careServices,
        paymentOptions: paymentOptionsInput(draft.value.paymentOptions),
        openingHours: openingHoursInput(draft.value.openingHours),
        additionalInfoEn: draft.value.additionalInfoEn.trim(),
        additionalInfoJa: draft.value.additionalInfoJa.trim()
    })
    saving.value = false
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return
    }
    toast.success(t('listing.live.saved'))
    await load()
}

watch(() => props.listing.facilityId, () => {
    void load()
}, { immediate: true })
</script>
