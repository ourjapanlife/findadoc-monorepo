<template>
    <section
        class="flex flex-col gap-4 p-3 md:h-full md:min-h-0 md:overflow-y-auto md:p-4"
        data-testid="mod-license-checks"
    >
        <div class="flex max-w-2xl flex-col gap-2">
            <p class="m-0 text-sm text-primary-text-muted">
                {{ t('verification.licenses.help') }}
            </p>
            <a
                :href="MHLW_LICENSE_SEARCH_URL"
                target="_blank"
                rel="noopener noreferrer"
                class="w-fit text-sm font-semibold text-primary underline underline-offset-4"
                data-testid="mod-license-search-link"
            >
                {{ t('verification.licenses.openSearch') }}
                <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span>
            </a>
        </div>
        <ChikoLoader
            v-if="checks === undefined"
            size="sm"
            hide-label
        />
        <div
            v-else-if="checks === null"
            class="flex flex-col items-start gap-3"
        >
            <p
                class="field-error"
                role="alert"
                data-testid="mod-license-checks-error"
            >
                {{ t('verification.loadError') }}
            </p>
            <button
                type="button"
                class="btn btn-secondary btn-sm"
                @click="load"
            >
                {{ t('verification.retry') }}
            </button>
        </div>
        <p
            v-else-if="checks.length === 0"
            class="m-0 text-primary-text-muted"
            data-testid="mod-license-checks-empty"
        >
            {{ t('verification.licenses.empty') }}
        </p>
        <ul
            v-else
            class="m-0 flex max-w-3xl list-none flex-col gap-4 p-0"
        >
            <li
                v-for="check in checks"
                :key="check.accountId"
            >
                <article
                    class="card flex flex-col gap-4 p-4 shadow-card md:p-5"
                    :aria-labelledby="`license-check-${check.accountId}`"
                    :data-testid="`mod-license-check-${check.accountId}`"
                >
                    <header class="flex flex-col gap-1">
                        <h2
                            :id="`license-check-${check.accountId}`"
                            class="text-lg font-semibold text-primary-text"
                        >
                            <NuxtLink
                                :to="healthcareProfessionalPath(check.professionalId)"
                                class="underline-offset-4 hover:underline"
                            >
                                {{ nameLines(check.names)[0] || t('verification.notGiven') }}
                            </NuxtLink>
                        </h2>
                        <p class="m-0 text-sm text-primary-text-muted">
                            {{ sentOn(check) }}
                        </p>
                    </header>
                    <dl class="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
                        <dt class="font-semibold text-primary-text-muted">
                            {{ t('verification.licenses.names') }}
                        </dt>
                        <dd class="m-0 flex flex-col text-primary-text">
                            <span
                                v-for="line in nameLines(check.names)"
                                :key="line"
                            >{{ line }}</span>
                        </dd>
                        <dt class="font-semibold text-primary-text-muted">
                            {{ t('verification.licenses.number') }}
                        </dt>
                        <dd
                            class="m-0 font-mono text-base font-semibold text-primary-text"
                            :data-testid="`mod-license-number-${check.accountId}`"
                        >
                            {{ check.registrationNumber }}
                        </dd>
                        <dt class="font-semibold text-primary-text-muted">
                            {{ t('verification.licenses.year') }}
                        </dt>
                        <dd
                            class="m-0 font-semibold text-primary-text"
                            :data-testid="`mod-license-year-${check.accountId}`"
                        >
                            {{ check.registrationYear }}
                        </dd>
                        <dt class="font-semibold text-primary-text-muted">
                            {{ t('verification.licenses.invitedBy') }}
                        </dt>
                        <dd class="m-0 text-primary-text">
                            <NuxtLink
                                :to="facilityPath(check.invitedByFacilityId)"
                                class="text-primary underline underline-offset-4"
                                :data-testid="`mod-license-clinic-${check.accountId}`"
                            >
                                {{ clinicName(check.invitedByFacilityId) }}
                            </NuxtLink>
                        </dd>
                    </dl>
                    <ModDecisionPanel
                        :approve-label="t('verification.licenses.verify')"
                        :reject-label="t('verification.licenses.reject')"
                        :note-help="t('verification.licenses.noteHelp')"
                        :confirm-title="t('verification.licenses.verifyConfirmTitle')"
                        :confirm-message="verifyConfirm(check)"
                        :decide="(verified, note) => decide(check.accountId, verified, note)"
                        :test-id="`mod-license-decision-${check.accountId}`"
                    />
                </article>
            </li>
        </ul>
    </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from '#imports'
import type { Facility, ProfessionalLicenseCheck } from '@findadoc/graphql'
import ChikoLoader from '@findadoc/web-base/components/common/ChikoLoader.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { formatToReadableDate } from '@findadoc/web-base/utils/dateUtils'
import ModDecisionPanel from '~/components/moderation/ModDecisionPanel.vue'
import {
    decisionNoteInput,
    MHLW_LICENSE_SEARCH_URL,
    nameLines,
    verificationErrorKey
} from '~/utils/listingVerification'
import {
    decideProfessionalLicense,
    fetchFacilitiesById,
    fetchProfessionalLicenseChecks
} from '~/utils/listingVerificationApi'
import { facilityPath, healthcareProfessionalPath } from '~/utils/moderationRoutes'
import { displayClinicName } from '~/utils/submissionApproveReview'

/**
 * Doctor registration numbers to check, oldest first. The moderator looks up the name, the
 * 医籍登録番号, and the year in the MHLW search, then marks the license verified or rejected.
 */
const { t, locale } = useI18n()
const toast = useAppToast()
const { refresh: refreshCounts } = useVerificationCounts()
// undefined while loading, null when the API failed.
const checks = ref<ProfessionalLicenseCheck[] | null | undefined>(undefined)
const clinics = ref<Record<string, Facility>>({})

function sentOn(check: ProfessionalLicenseCheck): string {
    return t('verification.licenses.sentOn', { date: formatToReadableDate(check.submittedAt, locale.value) })
}

function verifyConfirm(check: ProfessionalLicenseCheck): string {
    return t('verification.licenses.verifyConfirm', { name: nameLines(check.names)[0] ?? '' })
}

function clinicName(facilityId: string): string {
    const clinic = clinics.value[facilityId]
    return (clinic ? displayClinicName(clinic) : '') || facilityId
}

let loads = 0

async function load(): Promise<void> {
    const current = ++loads
    checks.value = undefined
    const result = await fetchProfessionalLicenseChecks()
    if (current !== loads) {
        return
    }
    if (!result.ok) {
        checks.value = null
        return
    }
    const loadedClinics = await fetchFacilitiesById(result.data.map(check => check.invitedByFacilityId))
    if (current !== loads) {
        return
    }
    clinics.value = loadedClinics
    checks.value = result.data
}

async function decide(accountId: string, verified: boolean, note: string): Promise<void> {
    const result = await decideProfessionalLicense({ accountId, verified, note: decisionNoteInput(note) })
    if (!result.ok) {
        toast.error(t(verificationErrorKey(result.code)))
        return
    }
    void refreshCounts()
    toast.success(t(verified ? 'verification.licenses.verified' : 'verification.licenses.rejected'))
    checks.value = (checks.value ?? []).filter(check => check.accountId !== accountId)
}

onMounted(load)
</script>
