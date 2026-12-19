<template>
    <div
        class="flex max-w-3xl flex-col gap-5 p-4 md:p-5"
        data-testid="mod-claim-review"
    >
        <ChikoLoader
            v-if="review === undefined"
            size="sm"
            hide-label
        />
        <div
            v-else-if="review === null"
            class="flex flex-col items-start gap-3"
        >
            <p
                class="field-error"
                role="alert"
                data-testid="mod-claim-error"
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
            v-else-if="review === 'missing'"
            class="text-primary-text-muted"
            data-testid="mod-claim-not-found"
        >
            {{ t('verification.claim.notFound') }}
        </p>
        <template v-else-if="loaded && claim">
            <header class="flex flex-col gap-2">
                <span
                    class="w-fit rounded-full border border-accent-bg px-3 py-0.5 text-sm font-semibold text-primary-text"
                    data-testid="mod-claim-status"
                >
                    {{ t(claimStatusKey(claim.status)) }}
                </span>
                <h2
                    class="page-title-sm"
                    data-testid="mod-claim-clinic-name"
                >
                    <span
                        v-if="claim.facilityNameEn"
                        lang="en"
                    >{{ claim.facilityNameEn }}</span>
                    <span
                        v-if="claim.facilityNameEn && claim.facilityNameJa"
                        aria-hidden="true"
                    > · </span>
                    <span
                        v-if="claim.facilityNameJa"
                        lang="ja"
                    >{{ claim.facilityNameJa }}</span>
                </h2>
                <div class="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <NuxtLink
                        :to="facilityPath(claim.facilityId)"
                        class="text-primary underline underline-offset-4"
                        data-testid="mod-claim-facility-link"
                    >
                        {{ t('verification.claim.openFacility') }}
                    </NuxtLink>
                    <NuxtLink
                        v-if="canOpenClinicAccount"
                        :to="clinicAccountPath(claim.facilityId)"
                        class="text-primary underline underline-offset-4"
                        data-testid="mod-claim-clinic-account-link"
                    >
                        {{ t('verification.claim.openClinicAccount') }}
                    </NuxtLink>
                </div>
                <p class="m-0 text-sm text-primary-text-muted">
                    {{ t('verification.claim.sentOn', { date: sentDate }) }}
                </p>
            </header>

            <section
                class="flex flex-col gap-2"
                aria-labelledby="mod-claim-listing-heading"
            >
                <h3
                    id="mod-claim-listing-heading"
                    class="text-base font-semibold text-primary-text"
                >
                    {{ t('verification.claim.listingHeading') }}
                </h3>
                <dl class="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
                    <dt class="font-semibold text-primary-text-muted">
                        {{ t('verification.claim.phone') }}
                    </dt>
                    <dd
                        class="m-0 text-primary-text"
                        data-testid="mod-claim-phone"
                    >
                        {{ claim.facilityPhone || t('verification.notGiven') }}
                    </dd>
                    <dt class="font-semibold text-primary-text-muted">
                        {{ t('verification.claim.website') }}
                    </dt>
                    <dd
                        class="m-0 wrap-anywhere text-primary-text"
                        data-testid="mod-claim-website"
                    >
                        <a
                            v-if="websiteLink"
                            :href="websiteLink"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="text-primary underline underline-offset-4"
                        >
                            {{ websiteLink }}
                            <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span>
                        </a>
                        <template v-else>
                            {{ loaded.facilityWebsite || t('verification.notGiven') }}
                        </template>
                    </dd>
                </dl>
            </section>

            <section
                class="flex flex-col gap-2"
                aria-labelledby="mod-claim-claimant-heading"
            >
                <h3
                    id="mod-claim-claimant-heading"
                    class="text-base font-semibold text-primary-text"
                >
                    {{ t('verification.claim.claimantHeading') }}
                </h3>
                <dl class="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
                    <dt class="font-semibold text-primary-text-muted">
                        {{ t('verification.claim.name') }}
                    </dt>
                    <dd
                        class="m-0 text-primary-text"
                        data-testid="mod-claim-claimant-name"
                    >
                        {{ claim.claimantName || t('verification.notGiven') }}
                    </dd>
                    <dt class="font-semibold text-primary-text-muted">
                        {{ t('verification.claim.title') }}
                    </dt>
                    <dd
                        class="m-0 text-primary-text"
                        data-testid="mod-claim-claimant-title"
                    >
                        {{ claim.claimantTitle || t('verification.notGiven') }}
                    </dd>
                    <dt class="font-semibold text-primary-text-muted">
                        {{ t('verification.claim.email') }}
                    </dt>
                    <dd
                        class="m-0 wrap-anywhere text-primary-text"
                        data-testid="mod-claim-email"
                    >
                        {{ loaded.email }}
                    </dd>
                    <dt class="font-semibold text-primary-text-muted">
                        {{ t('verification.claim.attested') }}
                    </dt>
                    <dd class="m-0 text-primary-text">
                        {{ claim.attested ? t('verification.yes') : t('verification.no') }}
                    </dd>
                </dl>
            </section>

            <section
                class="flex flex-col gap-2"
                aria-labelledby="mod-claim-checks-heading"
            >
                <h3
                    id="mod-claim-checks-heading"
                    class="text-base font-semibold text-primary-text"
                >
                    {{ t('verification.claim.checksHeading') }}
                </h3>
                <ul class="m-0 flex list-none flex-col gap-2 p-0 text-sm">
                    <li
                        class="flex items-start gap-2"
                        data-testid="mod-claim-email-match"
                    >
                        <span
                            :class="claim.emailDomainMatched ? 'text-success' : 'text-primary-text-muted'"
                            aria-hidden="true"
                        >{{ claim.emailDomainMatched ? '✓' : '–' }}</span>
                        <span class="text-primary-text">
                            {{ claim.emailDomainMatched
                                ? t('verification.claim.emailMatched', { host: websiteDomain })
                                : t('verification.claim.emailNotMatched') }}
                        </span>
                    </li>
                    <li
                        class="flex items-start gap-2"
                        data-testid="mod-claim-contact"
                    >
                        <span
                            :class="claim.contactVerified ? 'text-success' : 'text-primary-text-muted'"
                            aria-hidden="true"
                        >{{ claim.contactVerified ? '✓' : '–' }}</span>
                        <span class="text-primary-text">
                            {{ t(claimContactKey(claim), { count: claim.contactCodeAttemptsLeft }) }}
                        </span>
                    </li>
                    <li
                        v-if="!claim.contactVerified && claim.contactCodeEmailedAt"
                        class="flex items-start gap-2"
                        data-testid="mod-claim-code-emailed"
                    >
                        <span
                            class="text-primary-text-muted"
                            aria-hidden="true"
                        >✉</span>
                        <span class="text-primary-text">
                            {{ t('verification.claim.codeEmailed', {
                                date: formatToReadableDate(claim.contactCodeEmailedAt, locale) }) }}
                        </span>
                    </li>
                </ul>
            </section>

            <ModListingClaimCall
                v-if="claimNeedsCall(claim)"
                :claim-id="claim.id"
                :phone="claim.facilityPhone ?? ''"
                :claimant-name="claim.claimantName ?? ''"
                :code-active="loaded.callCodeActive"
                :attempts-left="claim.contactCodeAttemptsLeft"
                @refresh="load"
            />

            <section
                class="flex flex-col gap-2"
                aria-labelledby="mod-claim-document-heading"
            >
                <h3
                    id="mod-claim-document-heading"
                    class="text-base font-semibold text-primary-text"
                >
                    {{ t('verification.claim.documentHeading') }}
                </h3>
                <p
                    class="m-0 text-sm text-primary-text"
                    data-testid="mod-claim-document-kind"
                >
                    {{ t(documentKindKey(claim.documentKind)) }}
                </p>
                <div
                    v-if="claim.hasDocument"
                    class="flex flex-wrap items-center gap-3"
                >
                    <button
                        type="button"
                        class="btn btn-secondary btn-sm"
                        :disabled="openingDocument"
                        :aria-busy="openingDocument"
                        data-testid="mod-claim-view-document"
                        @click="openDocument"
                    >
                        <ButtonSpinner v-if="openingDocument" />
                        {{ t('verification.claim.viewDocument') }}
                        <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span>
                    </button>
                    <a
                        v-if="documentLink"
                        :href="documentLink"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-sm text-primary underline underline-offset-4"
                        data-testid="mod-claim-document-link"
                    >
                        {{ t('verification.claim.documentFallback') }}
                        <span class="sr-only">{{ ` ${t('common.opensInNewTab')}` }}</span>
                    </a>
                </div>
                <p
                    v-else
                    class="m-0 text-sm text-primary-text-muted"
                >
                    {{ t('verification.claim.noDocument') }}
                </p>
            </section>

            <ModDecisionPanel
                v-if="claim.status === ListingClaimStatus.Pending"
                :key="claim.id"
                :approve-label="t('verification.claim.approve')"
                :reject-label="t('verification.claim.reject')"
                :note-help="t('verification.claim.noteHelp')"
                :confirm-title="t('verification.claim.approveConfirmTitle')"
                :confirm-message="t('verification.claim.approveConfirm', { clinic: clinicName })"
                :approve-blocked-reason="approveBlockKey === null ? '' : t(approveBlockKey)"
                :decide="decide"
                test-id="mod-claim-decision"
            />
            <section
                v-else-if="claim.decidedAt"
                class="flex flex-col gap-1 rounded-lg border border-accent-bg p-4 text-sm"
                data-testid="mod-claim-decided"
            >
                <p class="m-0 font-semibold text-primary-text">
                    {{ t('verification.claim.decidedOn', { date: formatToReadableDate(claim.decidedAt, locale) }) }}
                </p>
                <p
                    v-if="claim.decisionNote"
                    class="m-0 wrap-anywhere whitespace-pre-line text-primary-text"
                >
                    {{ claim.decisionNote }}
                </p>
            </section>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from '#imports'
import { ListingClaimStatus, type ListingClaimReview } from '@findadoc/graphql'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import ChikoLoader from '@findadoc/web-base/components/common/ChikoLoader.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { formatToReadableDate } from '@findadoc/web-base/utils/dateUtils'
import ModDecisionPanel from '~/components/moderation/ModDecisionPanel.vue'
import ModListingClaimCall from '~/components/moderation/ModListingClaimCall.vue'
import { ADMIN_SCOPE } from '~/utils/adminAccess'
import {
    claimApproveBlockKey,
    claimContactKey,
    claimNeedsCall,
    claimStatusKey,
    decisionNoteInput,
    documentHref,
    documentKindKey,
    httpsHref,
    verificationErrorKey,
    websiteHost
} from '~/utils/listingVerification'
import {
    decideListingClaim,
    fetchListingClaimDocumentUrl,
    fetchListingClaimReview
} from '~/utils/listingVerificationApi'
import {
    clinicAccountPath,
    facilityPath,
    MODERATION_SECTION,
    moderationListPath
} from '~/utils/moderationRoutes'

/**
 * One listing claim (apps/server/docs/listing-claims.md): who is asking, how their contact was
 * checked, and their document. Approving makes the claimant the listing's owner; a rejection's note
 * is shown to them.
 */
const props = defineProps<{
    claimId: string
}>()

const { t, locale } = useI18n()
const toast = useAppToast()
const router = useRouter()
const scopes = useAdminScopes()
const { refresh: refreshCounts } = useVerificationCounts()
// undefined while loading, null when the API failed, 'missing' when there is no such claim.
const review = ref<ListingClaimReview | null | undefined | 'missing'>(undefined)
const openingDocument = ref(false)
const documentLink = ref<string | null>(null)

const loaded = computed(() => review.value !== null && review.value !== undefined && review.value !== 'missing'
    ? review.value
    : null)
const claim = computed(() => loaded.value?.claim ?? null)
const clinicName = computed(() => loaded.value?.claim.facilityNameEn || loaded.value?.claim.facilityNameJa || '')
const websiteLink = computed(() => httpsHref(loaded.value?.facilityWebsite))
const websiteDomain = computed(() => websiteHost(loaded.value?.facilityWebsite))
const sentDate = computed(() => {
    const current = loaded.value?.claim
    return current ? formatToReadableDate(current.submittedAt ?? current.createdDate, locale.value) : ''
})
const approveBlockKey = computed(() => loaded.value === null ? null : claimApproveBlockKey(loaded.value.claim))
const canOpenClinicAccount = computed(() => scopes.value.includes(ADMIN_SCOPE.writeClinicMemberships))

let loads = 0

async function load(): Promise<void> {
    const current = ++loads
    const claimId = props.claimId
    const result = await fetchListingClaimReview(claimId)
    if (current !== loads) {
        return
    }
    if (!result.ok) {
        review.value = null
        return
    }
    review.value = result.data ?? 'missing'
}

async function openDocument(): Promise<void> {
    if (openingDocument.value) {
        return
    }
    openingDocument.value = true
    const claimId = props.claimId
    try {
        const result = await fetchListingClaimDocumentUrl(claimId)
        if (claimId !== props.claimId) {
            return
        }
        const href = result.ok ? documentHref(result.data) : null
        if (href === null) {
            toast.error(t(result.ok ? 'verification.claim.documentMissing' : verificationErrorKey(result.code)))
            return
        }
        // The link lasts 5 minutes. It also shows on the page in case the browser blocked the new tab.
        documentLink.value = href
        window.open(href, '_blank', 'noopener,noreferrer')
    } finally {
        openingDocument.value = false
    }
}

async function decide(approve: boolean, note: string): Promise<void> {
    const claimId = props.claimId
    const result = await decideListingClaim({ claimId, approve, note: decisionNoteInput(note) })
    if (!result.ok) {
        toast.error(t(verificationErrorKey(result.code)))
        return
    }
    void refreshCounts()
    toast.success(t(approve ? 'verification.claim.approved' : 'verification.claim.rejected'))
    await router.push(moderationListPath(MODERATION_SECTION.claims))
}

watch(() => props.claimId, () => {
    review.value = undefined
    documentLink.value = null
    void load()
})

onMounted(load)
</script>
