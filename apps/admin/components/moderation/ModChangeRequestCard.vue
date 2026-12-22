<template>
    <article
        class="card flex flex-col gap-4 p-4 shadow-card md:p-5"
        :aria-labelledby="headingId"
        :data-testid="`mod-change-request-${request.id}`"
    >
        <header class="flex flex-col gap-1">
            <span class="text-xs font-semibold tracking-wide text-primary-text-muted uppercase">
                {{ parsed.kind === 'professional' ? t('verification.changes.doctorKind') : t('verification.changes.clinicKind') }}
            </span>
            <h2
                :id="headingId"
                class="text-lg font-semibold text-primary-text"
            >
                <NuxtLink
                    v-if="targetPath"
                    :to="targetPath"
                    class="underline-offset-4 hover:underline"
                    :data-testid="`mod-change-request-target-${request.id}`"
                >
                    {{ targetName }}
                </NuxtLink>
                <template v-else>
                    {{ targetName }}
                </template>
            </h2>
            <p class="m-0 text-sm text-primary-text-muted">
                {{ t('verification.changes.sentOn', { date: formatToReadableDate(request.createdDate, locale) }) }}
            </p>
        </header>

        <p
            v-if="parsed.kind === 'unreadable'"
            class="m-0 text-sm text-primary-text"
            role="alert"
            :data-testid="`mod-change-request-unreadable-${request.id}`"
        >
            {{ t('verification.changes.unreadable') }}
        </p>
        <template v-else>
            <p
                v-if="currentMissing"
                class="m-0 text-sm text-error"
                role="alert"
            >
                {{ t('verification.changes.currentMissing') }}
            </p>
            <div class="flex flex-col gap-3">
                <ModBeforeAfter
                    v-for="row in rows"
                    :key="row.field"
                    :row="row"
                    :test-id="`mod-change-request-${request.id}-row`"
                />
            </div>
            <a
                v-if="mapsLink"
                :href="mapsLink"
                target="_blank"
                rel="noopener noreferrer"
                class="w-fit text-sm text-primary underline underline-offset-4"
                :data-testid="`mod-change-request-maps-${request.id}`"
            >
                {{ t('verification.changes.openMaps') }}
                <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span>
            </a>
            <div class="flex flex-col gap-1">
                <h3 class="text-sm font-semibold text-primary-text">
                    {{ t('verification.changes.noteHeading') }}
                </h3>
                <p
                    class="m-0 text-sm wrap-anywhere whitespace-pre-line text-primary-text"
                    :data-testid="`mod-change-request-note-${request.id}`"
                >
                    {{ requestNote || t('verification.changes.noNote') }}
                </p>
            </div>
            <div
                v-if="needsCity"
                class="flex flex-col gap-2 rounded-lg border border-warning/50 bg-warning/10 p-4"
                :data-testid="`mod-change-request-city-${request.id}`"
            >
                <p class="m-0 text-sm text-primary-text">
                    {{ t('verification.changes.cityHint') }}
                </p>
                <ModCityPicker
                    :id="`mod-change-request-city-picker-${request.id}`"
                    :label="t('verification.changes.cityLabel')"
                    :prefecture-en="cityPrefectureEn"
                    :city-id="cityId"
                    :test-id="`mod-change-request-city-picker-${request.id}`"
                    required
                    @select="pickCity"
                />
            </div>
        </template>

        <ModDecisionPanel
            :approve-label="t('verification.changes.approve')"
            :reject-label="t('verification.changes.reject')"
            :note-help="t('verification.changes.noteHelp')"
            :confirm-title="t('verification.changes.approveConfirmTitle')"
            :confirm-message="t('verification.changes.approveConfirm', { name: targetName })"
            :approve-blocked-reason="approveBlockedReason"
            :decide="decide"
            :test-id="`mod-change-request-decision-${request.id}`"
        />
    </article>
</template>

<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from '#imports'
import type { Facility, HealthcareProfessional, ListingChangeRequest } from '@findadoc/graphql'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import type { CityOption } from '@findadoc/web-base/utils/cityOptions'
import { formatToReadableDate } from '@findadoc/web-base/utils/dateUtils'
import ModBeforeAfter from '~/components/moderation/ModBeforeAfter.vue'
import ModCityPicker from '~/components/moderation/ModCityPicker.vue'
import ModDecisionPanel from '~/components/moderation/ModDecisionPanel.vue'
import {
    changeNeedsCity,
    decisionNoteInput,
    facilityChangeRows,
    httpsHref,
    nameLines,
    parseChangeRequest,
    professionalChangeRows,
    verificationErrorKey
} from '~/utils/listingVerification'
import { decideListingChangeRequest } from '~/utils/listingVerificationApi'
import { facilityPath, healthcareProfessionalPath } from '~/utils/moderationRoutes'
import { displayClinicName } from '~/utils/submissionApproveReview'

/** One owner or doctor change: before and after, the requester's note, and the decision. */
const props = defineProps<{
    request: ListingChangeRequest
    /** The clinic as the listing has it now, or null for a doctor change or a clinic that did not load. */
    facility: Facility | null
    professional: HealthcareProfessional | null
}>()

const emit = defineEmits<{
    decided: [requestId: string]
}>()

const { t, locale } = useI18n()
const toast = useAppToast()
const { refresh: refreshCounts } = useVerificationCounts()
const headingId = `change-request-${useId()}`
const cityId = ref('')

const parsed = computed(() => parseChangeRequest(props.request))
const needsCity = computed(() => changeNeedsCity(parsed.value))
const requestNote = computed(() => parsed.value.kind === 'unreadable' ? '' : parsed.value.changes.note ?? '')

const rows = computed(() => {
    const current = parsed.value
    if (current.kind === 'facility') {
        return facilityChangeRows(props.facility, current.changes)
    }
    if (current.kind === 'professional') {
        return professionalChangeRows(props.professional?.names ?? null, current.changes)
    }
    return []
})

const currentMissing = computed(() => (parsed.value.kind === 'facility' && props.facility === null)
  || (parsed.value.kind === 'professional' && props.professional === null))

const targetName = computed(() => {
    if (props.request.facilityId) {
        return (props.facility ? displayClinicName(props.facility) : '') || props.request.facilityId
    }
    const names = props.professional ? nameLines(props.professional.names) : []
    return names.join(' · ') || props.request.professionalId || t('verification.notGiven')
})

const targetPath = computed(() => {
    if (props.request.facilityId) {
        return facilityPath(props.request.facilityId)
    }
    return props.request.professionalId ? healthcareProfessionalPath(props.request.professionalId) : ''
})

const mapsLink = computed(() => parsed.value.kind === 'facility' ? httpsHref(parsed.value.changes.googleMapsUrl) : null)

// The list follows the prefecture the owner sent, or the clinic's own.
const cityPrefectureEn = computed(() => {
    const current = parsed.value
    const requested = current.kind === 'facility' ? current.changes.address?.prefectureEn ?? '' : ''
    return requested || props.facility?.contact?.address?.prefectureEn || ''
})

const approveBlockedReason = computed(() => {
    if (parsed.value.kind === 'unreadable') {
        return t('verification.changes.cannotApproveUnreadable')
    }
    return needsCity.value && cityId.value === '' ? t('verification.changes.pickCityFirst') : ''
})

function pickCity(city: CityOption | null): void {
    cityId.value = city?.id ?? ''
}

async function decide(approve: boolean, note: string): Promise<void> {
    const requestId = props.request.id
    const result = await decideListingChangeRequest({
        requestId,
        approve,
        note: decisionNoteInput(note),
        ...(approve && needsCity.value ? { cityId: cityId.value } : {})
    })
    if (!result.ok) {
        toast.error(t(verificationErrorKey(result.code)))
        return
    }
    void refreshCounts()
    toast.success(t(approve ? 'verification.changes.approved' : 'verification.changes.rejected'))
    emit('decided', requestId)
}
</script>
