<template>
    <div
        class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6"
        data-testid="doctor-profile"
    >
        <p
            v-if="loading"
            class="text-primary-text-muted"
        >
            {{ t('clinicDashboard.loading') }}
        </p>
        <div
            v-else-if="profile === null || professional === null || draft === null"
            class="flex flex-col gap-2"
            data-testid="doctor-profile-none"
        >
            <h1 class="text-2xl font-semibold">
                {{ t('listing.profile.noneHeading') }}
            </h1>
            <p class="text-primary-text-muted">
                {{ t('listing.profile.noneHelp') }}
            </p>
        </div>
        <template v-else>
            <header class="flex flex-col gap-1">
                <p class="eyebrow">
                    {{ t('listing.profile.eyebrow') }}
                </p>
                <h1 class="page-title-sm">
                    {{ displayName }}
                </h1>
            </header>

            <!-- License: checked by a moderator against the MHLW search. -->
            <section
                class="card flex flex-col gap-4 p-5 shadow-card landscape:p-6"
                data-testid="doctor-license"
            >
                <div class="flex flex-wrap items-center gap-2">
                    <h2 class="text-xl font-bold text-primary-text">
                        {{ t('listing.profile.licenseHeading') }}
                    </h2>
                    <span
                        class="chip"
                        :class="{ 'chip-primary': profile.licenseStatus === ProfessionalLicenseStatus.Verified }"
                        data-testid="doctor-license-status"
                    >{{ t(licenseStatusKey(profile.licenseStatus)) }}</span>
                </div>
                <p
                    v-if="profile.licenseStatus === ProfessionalLicenseStatus.Pending"
                    class="m-0 text-sm text-primary-text-muted"
                >
                    {{ t('listing.profile.licensePending') }}
                </p>
                <p
                    v-else-if="profile.licenseStatus === ProfessionalLicenseStatus.Verified"
                    class="m-0 text-sm text-primary-text-muted"
                >
                    {{ t('listing.profile.licenseVerified') }}
                </p>
                <template v-else>
                    <p class="m-0 text-sm text-primary-text-muted">
                        {{ t('listing.profile.licenseHelp') }}
                    </p>
                    <p
                        v-if="profile.licenseDecisionNote"
                        class="m-0 rounded-lg bg-accent-bg/40 p-3 text-sm whitespace-pre-line text-primary-text"
                        data-testid="doctor-license-note"
                    >
                        {{ profile.licenseDecisionNote }}
                    </p>
                    <form
                        class="grid gap-3 landscape:grid-cols-[1fr_10rem_auto] landscape:items-end"
                        @submit.prevent="sendLicense"
                    >
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.profile.registrationNumber') }}</span>
                            <input
                                v-model="registrationNumber"
                                class="field font-mono"
                                inputmode="numeric"
                                pattern="[0-9０-９]{1,6}"
                                maxlength="6"
                                required
                                data-testid="doctor-license-number"
                            >
                        </label>
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.profile.registrationYear') }}</span>
                            <input
                                v-model.number="registrationYear"
                                type="number"
                                class="field"
                                min="1940"
                                :max="new Date().getFullYear()"
                                required
                                data-testid="doctor-license-year"
                            >
                        </label>
                        <button
                            type="submit"
                            class="btn btn-primary"
                            :disabled="busy !== null"
                            :aria-busy="busy === 'license'"
                            data-testid="doctor-license-submit"
                        >
                            <ButtonSpinner v-if="busy === 'license'" />
                            {{ t('listing.profile.licenseSubmit') }}
                        </button>
                    </form>
                    <p class="m-0 text-xs text-primary-text-muted">
                        {{ t('listing.profile.licensePrivacy') }}
                    </p>
                </template>
            </section>

            <!-- Everyday fields: on the site as soon as they are saved. -->
            <form
                class="card flex flex-col gap-6 p-5 shadow-card landscape:p-6"
                data-testid="doctor-profile-form"
                @submit.prevent="saveProfile"
            >
                <div class="flex flex-col gap-1">
                    <h2 class="text-xl font-bold text-primary-text">
                        {{ t('listing.profile.detailsHeading') }}
                    </h2>
                    <p class="m-0 text-sm text-primary-text-muted">
                        {{ t('listing.profile.detailsHelp') }}
                    </p>
                </div>

                <ListingChecklist
                    v-model="draft.spokenLanguages"
                    :legend="t('listing.profile.languages')"
                    :options="languageOptions"
                    test-id="doctor-language"
                />

                <fieldset class="flex flex-col gap-2">
                    <legend class="field-label">
                        {{ t('listing.profile.specialties') }}
                    </legend>
                    <details
                        v-for="group in specialtyGroups"
                        :key="group.code"
                        class="rounded-lg border border-accent-bg"
                        :open="group.selectedCount > 0"
                    >
                        <summary class="cursor-pointer p-3 font-semibold text-primary-text">
                            {{ group.label }}
                            <span
                                v-if="group.selectedCount > 0"
                                class="chip chip-primary ml-2"
                            >{{ group.selectedCount }}</span>
                        </summary>
                        <div class="px-3 pb-3">
                            <ListingChecklist
                                v-model="draft.specialties"
                                :legend="group.label"
                                :options="group.options"
                                :test-id="`doctor-specialty-${group.code}`"
                                class="[&>legend]:sr-only"
                            />
                        </div>
                    </details>
                </fieldset>

                <fieldset class="flex flex-col gap-2">
                    <legend class="field-label">
                        {{ t('listing.profile.gender') }}
                    </legend>
                    <div class="flex flex-wrap gap-2">
                        <label
                            v-for="option in genderOptions"
                            :key="option.value"
                            class="chip h-9 cursor-pointer gap-2 has-checked:border-primary has-checked:text-primary"
                        >
                            <input
                                v-model="draft.gender"
                                type="radio"
                                name="doctor-gender"
                                class="size-4 accent-primary"
                                :value="option.value"
                                :data-testid="`doctor-gender-${option.value}`"
                            >
                            {{ option.label }}
                        </label>
                    </div>
                </fieldset>

                <label class="flex flex-col">
                    <span class="field-label">{{ t('listing.profile.note') }}</span>
                    <textarea
                        v-model="draft.additionalInfoForPatients"
                        class="field field-textarea"
                        rows="4"
                        maxlength="2000"
                        data-testid="doctor-note"
                    />
                    <span class="field-hint">{{ t('listing.profile.noteHint') }}</span>
                </label>

                <button
                    type="submit"
                    class="btn btn-primary min-w-32 self-start"
                    :disabled="busy !== null"
                    :aria-busy="busy === 'profile'"
                    data-testid="doctor-profile-save"
                >
                    <ButtonSpinner v-if="busy === 'profile'" />
                    {{ t('listing.live.save') }}
                </button>
            </form>

            <!-- Name: a moderator checks it, as it must match the license. -->
            <section
                class="card flex flex-col gap-4 p-5 shadow-card landscape:p-6"
                data-testid="doctor-name"
            >
                <div class="flex flex-col gap-1">
                    <h2 class="text-xl font-bold text-primary-text">
                        {{ t('listing.profile.nameHeading') }}
                    </h2>
                    <p class="m-0 text-sm text-primary-text-muted">
                        {{ t('listing.profile.nameHelp') }}
                    </p>
                </div>
                <p
                    v-if="profile.pendingChange"
                    class="m-0 rounded-lg bg-accent-bg/40 p-3 text-sm text-primary-text"
                    data-testid="doctor-name-pending"
                >
                    {{ t('listing.profile.namePending') }}
                </p>
                <form
                    v-else
                    class="flex flex-col gap-3"
                    @submit.prevent="sendName"
                >
                    <div class="grid gap-3 landscape:grid-cols-2">
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.profile.lastNameJa') }}</span>
                            <input
                                v-model="names.lastNameJa"
                                class="field"
                                lang="ja"
                                required
                                data-testid="doctor-name-last-ja"
                            >
                        </label>
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.profile.firstNameJa') }}</span>
                            <input
                                v-model="names.firstNameJa"
                                class="field"
                                lang="ja"
                                required
                                data-testid="doctor-name-first-ja"
                            >
                        </label>
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.profile.lastNameEn') }}</span>
                            <input
                                v-model="names.lastNameEn"
                                class="field"
                                lang="en"
                                required
                                data-testid="doctor-name-last-en"
                            >
                        </label>
                        <label class="flex flex-col">
                            <span class="field-label">{{ t('listing.profile.firstNameEn') }}</span>
                            <input
                                v-model="names.firstNameEn"
                                class="field"
                                lang="en"
                                required
                                data-testid="doctor-name-first-en"
                            >
                        </label>
                    </div>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.moderated.note') }}</span>
                        <textarea
                            v-model="names.note"
                            class="field field-textarea"
                            rows="2"
                            maxlength="1000"
                            data-testid="doctor-name-note"
                        />
                    </label>
                    <button
                        type="submit"
                        class="btn btn-secondary self-start"
                        :disabled="busy !== null || !namesChanged"
                        :aria-busy="busy === 'name'"
                        data-testid="doctor-name-send"
                    >
                        <ButtonSpinner v-if="busy === 'name'" />
                        {{ t('listing.moderated.send') }}
                    </button>
                </form>
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import {
    Gender,
    Locale,
    ProfessionalLicenseStatus,
    type HealthcareProfessional,
    type MyProfessionalProfile,
    type Specialty
} from '@findadoc/graphql'
import { HIDDEN_SPECIALTIES, SPECIALTY_PICKER_GROUPS, specialtiesInGroup } from '@findadoc/utils'
import { useHead } from '#imports'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { correctionLanguageOptions } from '@findadoc/web-base/utils/facilityCorrection'
import { languageName } from '@findadoc/web-base/utils/languageName'
import { CATEGORY_LABEL_KEYS, SPECIALTY_LABEL_KEYS } from '@findadoc/web-base/utils/specialtyLabelKeys'
import ListingChecklist from '~/components/listing/ListingChecklist.vue'
import { listingErrorMessage } from '~/utils/listingErrors'
import { licenseStatusKey } from '~/utils/listingLabels'
import {
    fetchListingHome,
    fetchProfessional,
    requestMyProfileChange,
    submitMyLicense,
    updateMyProfessionalProfile
} from '~/utils/listingQuery'

/**
 * `/profile`: the signed-in doctor's own profile, once a clinic invited them by email and they
 * signed in with it (apps/server/docs/listing-claims.md). Languages, specialties, gender, and the
 * patient note go live; the name and the license number go to a moderator.
 */
const { t, locale } = useI18n()
const toast = useAppToast()

type ProfileDraft = {
    spokenLanguages: Locale[]
    specialties: Specialty[]
    gender: Gender
    additionalInfoForPatients: string
}

const profile = ref<MyProfessionalProfile | null>(null)
const professional = ref<HealthcareProfessional | null>(null)
const draft = ref<ProfileDraft | null>(null)
const loading = ref(true)
const busy = ref<'license' | 'profile' | 'name' | null>(null)
const registrationNumber = ref('')
const registrationYear = ref<number | ''>('')
const names = reactive({ firstNameJa: '', lastNameJa: '', firstNameEn: '', lastNameEn: '', note: '' })

function nameIn(localeCode: Locale) {
    return professional.value?.names.find(name => name.locale === localeCode)
}

const displayName = computed(() => {
    const ja = nameIn(Locale.JaJp)
    const en = nameIn(Locale.EnUs)
    const japanese = ja ? `${ja.lastName} ${ja.firstName}` : ''
    const romaji = en ? `${en.firstName} ${en.lastName}` : ''
    return isJapaneseLocale(locale.value) ? japanese || romaji : romaji || japanese
})

const namesChanged = computed(() => names.firstNameJa.trim() !== (nameIn(Locale.JaJp)?.firstName ?? '')
  || names.lastNameJa.trim() !== (nameIn(Locale.JaJp)?.lastName ?? '')
  || names.firstNameEn.trim() !== (nameIn(Locale.EnUs)?.firstName ?? '')
  || names.lastNameEn.trim() !== (nameIn(Locale.EnUs)?.lastName ?? ''))

const languageOptions = computed(() => correctionLanguageOptions(draft.value?.spokenLanguages ?? [])
    .map(code => ({ value: code, label: languageName(code, locale.value) })))

const specialtyGroups = computed(() => SPECIALTY_PICKER_GROUPS.map(group => {
    const options = specialtiesInGroup(group)
        .filter(code => !HIDDEN_SPECIALTIES.has(code) || draft.value?.specialties.includes(code))
        .map(code => ({ value: code, label: t(SPECIALTY_LABEL_KEYS[code]) }))
    return {
        code: group,
        label: t(CATEGORY_LABEL_KEYS[group]),
        options,
        selectedCount: options.filter(option => draft.value?.specialties.includes(option.value)).length
    }
}).filter(group => group.options.length > 0))

const genderOptions = computed(() => [
    { value: Gender.Female, label: t('listing.profile.genderFemale') },
    { value: Gender.Male, label: t('listing.profile.genderMale') },
    { value: Gender.Unspecified, label: t('listing.profile.genderUnspecified') }
])

function showProfessional(loaded: HealthcareProfessional): void {
    professional.value = loaded
    draft.value = {
        spokenLanguages: [...loaded.spokenLanguages],
        specialties: [...loaded.specialties],
        gender: loaded.gender,
        additionalInfoForPatients: loaded.additionalInfoForPatients ?? ''
    }
    names.firstNameJa = nameIn(Locale.JaJp)?.firstName ?? ''
    names.lastNameJa = nameIn(Locale.JaJp)?.lastName ?? ''
    names.firstNameEn = nameIn(Locale.EnUs)?.firstName ?? ''
    names.lastNameEn = nameIn(Locale.EnUs)?.lastName ?? ''
    names.note = ''
}

async function load(): Promise<void> {
    loading.value = true
    // The home query claims a pending doctor invite for the sign-in email.
    const home = await fetchListingHome()
    profile.value = home?.myProfessionalProfile ?? null
    const loaded = profile.value === null ? null : await fetchProfessional(profile.value.professionalId)
    if (loaded === null) {
        professional.value = null
        draft.value = null
    } else {
        showProfessional(loaded)
    }
    loading.value = false
}

async function sendLicense(): Promise<void> {
    if (busy.value !== null || registrationYear.value === '') {
        return
    }
    busy.value = 'license'
    const result = await submitMyLicense({
        registrationNumber: registrationNumber.value.trim(),
        registrationYear: registrationYear.value
    })
    busy.value = null
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return
    }
    profile.value = result.data
    registrationNumber.value = ''
    registrationYear.value = ''
    toast.success(t('listing.profile.licenseSent'))
}

async function saveProfile(): Promise<void> {
    if (busy.value !== null || draft.value === null) {
        return
    }
    busy.value = 'profile'
    const result = await updateMyProfessionalProfile({
        spokenLanguages: draft.value.spokenLanguages,
        specialties: draft.value.specialties,
        gender: draft.value.gender,
        additionalInfoForPatients: draft.value.additionalInfoForPatients.trim()
    })
    busy.value = null
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return
    }
    profile.value = result.data
    toast.success(t('listing.live.saved'))
}

async function sendName(): Promise<void> {
    if (busy.value !== null) {
        return
    }
    busy.value = 'name'
    const result = await requestMyProfileChange({
        names: [
            { firstName: names.firstNameEn.trim(), lastName: names.lastNameEn.trim(), locale: Locale.EnUs },
            { firstName: names.firstNameJa.trim(), lastName: names.lastNameJa.trim(), locale: Locale.JaJp }
        ],
        ...(names.note.trim() === '' ? {} : { note: names.note.trim() })
    })
    busy.value = null
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return
    }
    toast.success(t('listing.moderated.sent'))
    await load()
}

void load()

useHead(() => ({ title: t('listing.profile.eyebrow') }))
</script>
