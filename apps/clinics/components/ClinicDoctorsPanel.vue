<template>
    <section
        class="card flex flex-col gap-5 p-5 shadow-card landscape:p-6"
        data-testid="clinic-doctors-panel"
    >
        <div class="flex flex-col gap-1">
            <h2 class="text-xl font-bold tracking-tight text-primary-text">
                {{ t('listing.doctors.heading') }}
            </h2>
            <p class="text-sm text-primary-text-muted">
                {{ t('listing.doctors.help') }}
            </p>
        </div>

        <p
            v-if="listing.professionals.length === 0"
            class="m-0 text-primary-text-muted"
            data-testid="clinic-doctors-empty"
        >
            {{ t('listing.doctors.empty') }}
        </p>

        <ul
            v-else
            class="m-0 flex list-none flex-col divide-y divide-accent-bg p-0"
        >
            <li
                v-for="doctor in listing.professionals"
                :key="doctor.professionalId"
                class="flex flex-col gap-3 py-4 first:pt-0 last:pb-0"
                :data-testid="`clinic-doctor-${doctor.professionalId}`"
            >
                <div class="flex flex-wrap items-center gap-2">
                    <span class="font-semibold text-primary-text">{{ doctorName(doctor) }}</span>
                    <span
                        class="chip"
                        :class="{ 'chip-primary': doctor.claimed }"
                    >{{ statusLabel(doctor) }}</span>
                    <span
                        v-if="doctor.claimed"
                        class="chip"
                    >{{ t(licenseStatusKey(doctor.licenseStatus)) }}</span>
                </div>
                <p
                    v-if="doctor.invitedEmail"
                    class="m-0 text-sm text-primary-text-muted"
                >
                    {{ t('listing.doctors.invitedAs', { email: doctor.invitedEmail }) }}
                </p>
                <form
                    v-if="canInvite(doctor)"
                    class="flex flex-col gap-2 landscape:flex-row landscape:items-end"
                    @submit.prevent="invite(doctor)"
                >
                    <label class="flex flex-1 flex-col">
                        <span class="field-label">{{ t('listing.doctors.email') }}</span>
                        <input
                            v-model="emails[doctor.professionalId]"
                            type="email"
                            class="field"
                            required
                            maxlength="254"
                            autocomplete="off"
                            :data-testid="`clinic-doctor-email-${doctor.professionalId}`"
                        >
                    </label>
                    <button
                        type="submit"
                        class="btn btn-primary"
                        :disabled="invitingId !== null"
                        :aria-busy="invitingId === doctor.professionalId"
                        :data-testid="`clinic-doctor-invite-${doctor.professionalId}`"
                    >
                        <ButtonSpinner v-if="invitingId === doctor.professionalId" />
                        {{ doctor.invitedEmail ? t('listing.doctors.reinvite') : t('listing.doctors.invite') }}
                    </button>
                </form>
            </li>
        </ul>

        <p class="m-0 text-sm text-primary-text-muted">
            {{ t('listing.doctors.missing') }}
        </p>
    </section>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import { Locale, type ManagedListing, type ManagedProfessional } from '@findadoc/graphql'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { licenseStatusKey } from '~/utils/listingLabels'
import { listingErrorMessage } from '~/utils/listingErrors'
import { inviteProfessional } from '~/utils/listingQuery'

/**
 * The doctors listed at this clinic. The owner invites each by email; once the doctor signs in
 * with it they keep their own profile and send their license number for a moderator to check.
 */
const props = defineProps<{ listing: ManagedListing }>()
const emit = defineEmits<{ changed: [] }>()

const { t, locale } = useI18n()
const toast = useAppToast()
const emails = reactive<Record<string, string>>({})
const invitingId = ref<string | null>(null)

function doctorName(doctor: ManagedProfessional): string {
    const japanese = isJapaneseLocale(locale.value)
    const preferred = doctor.names.find(name => name.locale === (japanese ? Locale.JaJp : Locale.EnUs)) ?? doctor.names[0]
    if (preferred === undefined) {
        return t('listing.doctors.unnamed')
    }
    return preferred.locale === Locale.JaJp
        ? `${preferred.lastName} ${preferred.firstName}`
        : [preferred.firstName, preferred.middleName, preferred.lastName].filter(Boolean).join(' ')
}

function statusLabel(doctor: ManagedProfessional): string {
    if (doctor.claimed) {
        return t('listing.doctors.signedIn')
    }
    if (doctor.invitedByAnotherClinic) {
        return t('listing.doctors.otherClinic')
    }
    return doctor.invitedEmail ? t('listing.doctors.invited') : t('listing.doctors.notInvited')
}

/** Only this clinic's own invite can be sent or replaced, and only before the doctor signs in. */
function canInvite(doctor: ManagedProfessional): boolean {
    return !doctor.claimed && !doctor.invitedByAnotherClinic
}

async function invite(doctor: ManagedProfessional): Promise<void> {
    if (invitingId.value !== null) {
        return
    }
    invitingId.value = doctor.professionalId
    const result = await inviteProfessional(
        props.listing.facilityId,
        doctor.professionalId,
        emails[doctor.professionalId] ?? ''
    )
    invitingId.value = null
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return
    }
    toast.success(t('listing.doctors.inviteSent', { email: result.data.invitedEmail ?? '' }))
    emails[doctor.professionalId] = ''
    emit('changed')
}
</script>
