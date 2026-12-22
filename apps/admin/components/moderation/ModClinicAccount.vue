<template>
    <div
        class="flex flex-col gap-6 p-4 md:p-5"
        data-testid="mod-clinic-account"
    >
        <ChikoLoader
            v-if="account === undefined && !notFound"
            size="sm"
            hide-label
        />
        <div
            v-else-if="account === null"
            class="flex flex-col items-start gap-3"
        >
            <p
                class="field-error"
                role="alert"
                data-testid="mod-clinic-account-error"
            >
                {{ t('clinicAccount.loadError') }}
            </p>
            <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="load"
            >
                {{ t('clinicAccount.retry') }}
            </button>
        </div>
        <p
            v-else-if="notFound || account === undefined"
            class="text-primary-text-muted"
            data-testid="mod-clinic-account-not-found"
        >
            {{ t('clinicAccount.notFound') }}
        </p>
        <template v-else>
            <header class="flex flex-col gap-2">
                <h2
                    class="page-title-sm"
                    data-testid="mod-clinic-account-name"
                >
                    {{ account.clinic.clinicName }}
                </h2>
                <ModCopyId
                    :id="account.clinic.facilityId"
                    :label="t('clinicAccount.idLabel')"
                />
            </header>

            <div
                v-if="membersStale"
                role="alert"
                class="flex flex-wrap items-center gap-3 rounded-xl border border-error bg-error/10 p-3 text-sm text-primary-text"
                data-testid="mod-clinic-members-refresh-error"
            >
                <span class="min-w-0 flex-1">{{ t('clinicAccount.membersRefreshFailed') }}</span>
                <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    data-testid="mod-clinic-members-refresh-retry"
                    @click="reloadMembers"
                >
                    {{ t('clinicAccount.retry') }}
                </button>
            </div>
            <ModClinicMembers
                :facility-id="account.clinic.facilityId"
                :members="account.members"
                @changed="reloadMembers"
            />

            <section
                class="card flex max-w-3xl flex-col gap-5 p-5 shadow-card"
                aria-labelledby="clinic-booking-plan-heading"
                data-testid="mod-clinic-booking-plan"
            >
                <h3
                    id="clinic-booking-plan-heading"
                    class="text-lg font-bold text-primary-text"
                >
                    {{ t('clinicAccount.bookingPlanHeading') }}
                </h3>
                <ModClinicAddOnSwitch
                    :label="t('clinicAccount.takesBookings')"
                    :help="t('clinicAccount.takesBookingsHelp')"
                    :checked="account.hasBookingPlan"
                    :can-change="true"
                    :saving="savingBookingPlan"
                    :locked="savingBookingPlan || savingAddOn !== null"
                    test-id="mod-clinic-booking-plan-toggle"
                    @toggle="saveBookingPlan"
                />
            </section>

            <section
                class="card flex max-w-3xl flex-col gap-5 p-5 shadow-card"
                aria-labelledby="clinic-add-ons-heading"
                data-testid="mod-clinic-add-ons"
            >
                <div class="flex flex-col gap-1">
                    <h3
                        id="clinic-add-ons-heading"
                        class="text-lg font-bold text-primary-text"
                    >
                        {{ t('clinicAccount.addOnsHeading') }}
                    </h3>
                    <p class="text-sm text-primary-text-muted">
                        {{ t('clinicAccount.addOnsHelp') }}
                    </p>
                </div>
                <ModClinicAddOnSwitch
                    :label="t('clinicAccount.interpretation')"
                    :help="t('clinicAccount.interpretationHelp')"
                    :checked="account.addOns.offersInterpretation"
                    :can-change="account.addOns.canChangeInterpretation"
                    :saving="savingAddOn === 'interpretation'"
                    :locked="savingAddOn !== null"
                    test-id="mod-clinic-interpretation-toggle"
                    @toggle="saveInterpretation"
                />
                <ModClinicAddOnSwitch
                    :label="t('clinicAccount.sms')"
                    :help="t('clinicAccount.smsHelp')"
                    :checked="account.addOns.offersSms"
                    :can-change="account.addOns.canChangeSms"
                    :saving="savingAddOn === 'sms'"
                    :locked="savingAddOn !== null"
                    test-id="mod-clinic-sms-toggle"
                    @toggle="saveSms"
                />
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ChikoLoader from '@findadoc/web-base/components/common/ChikoLoader.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import ModClinicAddOnSwitch from '~/components/moderation/ModClinicAddOnSwitch.vue'
import ModClinicMembers from '~/components/moderation/ModClinicMembers.vue'
import ModCopyId from '~/components/moderation/ModCopyId.vue'
import {
    CLINIC_ADD_ON,
    fetchClinicAccount,
    fetchClinicMembers,
    setBookingPlan,
    setClinicAddOn,
    type ClinicAccountDetail,
    type ClinicAddOn
} from '~/utils/clinicAccounts'

/**
 * One clinic's account, for admins: who may sign in to its dashboard, and the add-ons Find a Doc turns
 * on, and whether it takes bookings at all. It shows no booking. The clinic's own dashboard is in the
 * clinics app.
 */
const props = defineProps<{
    facilityId: string
}>()

const { t } = useI18n()
const toast = useAppToast()
// undefined while loading, null when the API failed.
const account = ref<ClinicAccountDetail | null | undefined>(undefined)
const notFound = ref(false)
const savingAddOn = ref<ClinicAddOn | null>(null)
const savingBookingPlan = ref(false)
// A member change saved, but the list could not be read again: the shown list may be out of date.
const membersStale = ref(false)

// Each clinic opened is a new load. Only the last one may fill the page, and a request started for an
// earlier one changes nothing when it answers.
let loads = 0
// Member refreshes can overlap (an invite, then a removal). Only the latest one may fill the list.
let memberRefreshes = 0

async function load(): Promise<void> {
    const current = ++loads
    const loaded = await fetchClinicAccount(props.facilityId)
    if (current !== loads) {
        return
    }
    notFound.value = loaded === undefined
    account.value = loaded
}

/** The shown account, when it is still the clinic a request was made for. */
function shownAccount(facilityId: string): ClinicAccountDetail | null {
    const shown = account.value
    return shown !== null && shown !== undefined && shown.clinic.facilityId === facilityId ? shown : null
}

// A member change refreshes the members alone, so it never puts back add-ons read before a save.
async function reloadMembers(): Promise<void> {
    const facilityId = props.facilityId
    const current = loads
    const refresh = ++memberRefreshes
    const members = await fetchClinicMembers(facilityId)
    const shown = current === loads && refresh === memberRefreshes ? shownAccount(facilityId) : null
    if (shown === null) {
        return
    }
    membersStale.value = members === null
    if (members !== null) {
        account.value = { ...shown, members }
    }
}

// One add-on saves at a time: both switches are locked until the save answers. The answer changes
// only the add-ons, so members refreshed meanwhile stay.
async function saveAddOn(addOn: ClinicAddOn, enabled: boolean): Promise<void> {
    const facilityId = props.facilityId
    if (shownAccount(facilityId) === null || savingAddOn.value !== null) {
        return
    }
    savingAddOn.value = addOn
    const current = loads
    const saved = await setClinicAddOn(facilityId, addOn, enabled)
    if (current !== loads) {
        return
    }
    savingAddOn.value = null
    if (saved === null) {
        toast.error(t('clinicAccount.saveFailed'))
        return
    }
    const shown = shownAccount(facilityId)
    if (shown !== null) {
        account.value = { ...shown, addOns: saved }
    }
    toast.success(t('clinicAccount.saved'))
}

// The switch shows what the API saved. Turning it off keeps members and bookings, but closes the booking tabs.
async function sendBookingPlan(enabled: boolean): Promise<void> {
    const facilityId = props.facilityId
    if (shownAccount(facilityId) === null || savingBookingPlan.value) {
        return
    }
    savingBookingPlan.value = true
    const current = loads
    const saved = await setBookingPlan(facilityId, enabled)
    if (current !== loads) {
        return
    }
    savingBookingPlan.value = false
    if (saved === null) {
        toast.error(t('clinicAccount.saveFailed'))
        return
    }
    const shown = shownAccount(facilityId)
    if (shown !== null) {
        account.value = { ...shown, hasBookingPlan: saved }
    }
    toast.success(t('clinicAccount.saved'))
}

function saveBookingPlan(enabled: boolean): void {
    void sendBookingPlan(enabled)
}

function saveInterpretation(enabled: boolean): void {
    void saveAddOn(CLINIC_ADD_ON.interpretation, enabled)
}

function saveSms(enabled: boolean): void {
    void saveAddOn(CLINIC_ADD_ON.sms, enabled)
}

watch(() => props.facilityId, () => {
    account.value = undefined
    savingAddOn.value = null
    savingBookingPlan.value = false
    membersStale.value = false
    notFound.value = false
    void load()
})

onMounted(load)
</script>
