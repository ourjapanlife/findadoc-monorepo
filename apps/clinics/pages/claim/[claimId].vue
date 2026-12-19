<template>
    <div
        class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6"
        data-testid="claim-page"
    >
        <p
            v-if="loading"
            class="text-primary-text-muted"
        >
            {{ t('clinicDashboard.loading') }}
        </p>
        <div
            v-else-if="claim === null"
            class="flex flex-col gap-3"
            data-testid="claim-missing"
        >
            <h1 class="text-2xl font-semibold">
                {{ t('listing.claim.missing') }}
            </h1>
            <NuxtLink
                to="/claim"
                class="btn btn-secondary self-start"
            >
                {{ t('listing.claim.startAgain') }}
            </NuxtLink>
        </div>
        <template v-else>
            <header class="flex flex-col gap-2">
                <p class="eyebrow">
                    {{ t('listing.claim.eyebrow') }}
                </p>
                <h1 class="page-title-sm">
                    {{ facilityName }}
                </h1>
                <span
                    class="chip self-start"
                    :class="{ 'chip-primary': claim.status === ListingClaimStatus.Approved }"
                    data-testid="claim-status"
                >{{ t(claimStatusKey(claim.status)) }}</span>
            </header>

            <!-- A draft: the steps before sending. -->
            <template v-if="claim.status === ListingClaimStatus.Draft">
                <nav :aria-label="t('listing.claim.stepsLabel')">
                    <ol class="m-0 flex list-none gap-2 p-0">
                        <li
                            v-for="(item, index) in CLAIM_STEPS"
                            :key="item"
                            class="flex-1"
                        >
                            <NuxtLink
                                v-if="isReachable(item)"
                                :to="{ query: { step: item } }"
                                class="flex flex-col gap-1 border-t-4 pt-2 text-sm"
                                :class="stepClass(item)"
                                :aria-current="step === item ? 'step' : undefined"
                                :data-testid="`claim-step-${item}`"
                            >
                                <span>{{ index + 1 }}. {{ t(`listing.claim.steps.${item}`) }}</span>
                            </NuxtLink>
                            <span
                                v-else
                                class="flex flex-col gap-1 border-t-4 border-accent-bg pt-2 text-sm text-primary-text-muted"
                            >
                                {{ index + 1 }}. {{ t(`listing.claim.steps.${item}`) }}
                            </span>
                        </li>
                    </ol>
                </nav>

                <form
                    v-if="step === 'details'"
                    class="card flex flex-col gap-4 p-5 shadow-card landscape:p-6"
                    data-testid="claim-details"
                    @submit.prevent="saveDetails"
                >
                    <div class="flex flex-col gap-1">
                        <h2 class="text-xl font-bold text-primary-text">
                            {{ t('listing.claim.detailsHeading') }}
                        </h2>
                        <p class="m-0 text-sm text-primary-text-muted">
                            {{ t('listing.claim.detailsHelp') }}
                        </p>
                    </div>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.claim.name') }}</span>
                        <input
                            v-model="claimantName"
                            class="field"
                            required
                            maxlength="100"
                            autocomplete="name"
                            data-testid="claim-name"
                        >
                    </label>
                    <label class="flex flex-col">
                        <span class="field-label">{{ t('listing.claim.title') }}</span>
                        <input
                            v-model="claimantTitle"
                            class="field"
                            required
                            maxlength="100"
                            autocomplete="organization-title"
                            :placeholder="t('listing.claim.titlePlaceholder')"
                            data-testid="claim-title"
                        >
                    </label>
                    <label class="flex items-start gap-3 rounded-lg border border-accent-bg p-3">
                        <input
                            v-model="attest"
                            type="checkbox"
                            class="mt-1 size-5 shrink-0 accent-primary"
                            required
                            data-testid="claim-attest"
                        >
                        <span class="text-sm text-primary-text">{{ t('listing.claim.attest', { clinic: facilityName }) }}</span>
                    </label>
                    <button
                        type="submit"
                        class="btn btn-primary self-start"
                        :disabled="busy"
                        :aria-busy="busy"
                        data-testid="claim-details-save"
                    >
                        <ButtonSpinner v-if="busy" />
                        {{ t('listing.claim.continue') }}
                    </button>
                </form>

                <form
                    v-else-if="step === 'document'"
                    class="card flex flex-col gap-4 p-5 shadow-card landscape:p-6"
                    data-testid="claim-document"
                    @submit.prevent="uploadDocument"
                >
                    <div class="flex flex-col gap-1">
                        <h2 class="text-xl font-bold text-primary-text">
                            {{ t('listing.claim.documentHeading') }}
                        </h2>
                        <p class="m-0 text-sm text-primary-text-muted">
                            {{ t('listing.claim.documentHelp') }}
                        </p>
                    </div>
                    <fieldset class="flex flex-col gap-2">
                        <legend class="field-label">
                            {{ t('listing.claim.documentKind') }}
                        </legend>
                        <label
                            v-for="kind in CLAIM_DOCUMENT_KINDS"
                            :key="kind"
                            class="flex cursor-pointer items-start gap-3 rounded-lg border border-accent-bg p-3
                                has-checked:border-primary"
                        >
                            <input
                                v-model="documentKind"
                                type="radio"
                                name="claim-document-kind"
                                class="mt-1 size-4 shrink-0 accent-primary"
                                :value="kind"
                                required
                                :data-testid="`claim-document-kind-${kind}`"
                            >
                            <span class="flex flex-col">
                                <span class="font-semibold text-primary-text">{{ t(`${documentKindKey(kind)}.name`) }}</span>
                                <span class="text-sm text-primary-text-muted">{{ t(`${documentKindKey(kind)}.hint`) }}</span>
                            </span>
                        </label>
                    </fieldset>
                    <p
                        v-if="claim.hasDocument && claim.documentKind"
                        class="m-0 rounded-lg bg-accent-bg/40 p-3 text-sm text-primary-text"
                        data-testid="claim-document-attached"
                    >
                        {{ t('listing.claim.documentAttached', { kind: t(`${documentKindKey(claim.documentKind)}.name`) }) }}
                    </p>
                    <label class="flex flex-col">
                        <span class="field-label">
                            {{ claim.hasDocument ? t('listing.claim.documentReplace') : t('listing.claim.documentFile') }}
                        </span>
                        <input
                            type="file"
                            class="field"
                            accept="application/pdf,image/jpeg,image/png"
                            :required="!claim.hasDocument"
                            data-testid="claim-document-file"
                            @change="onFile"
                        >
                        <span class="field-hint">{{ t('listing.claim.documentLimits') }}</span>
                    </label>
                    <p
                        v-if="fileProblem"
                        class="field-error"
                        role="alert"
                    >
                        {{ fileProblem === 'type' ? t('listing.claim.documentWrongType') : t('listing.claim.documentTooBig') }}
                    </p>
                    <div class="flex flex-wrap gap-2">
                        <button
                            type="submit"
                            class="btn btn-primary"
                            :disabled="busy || fileProblem !== null"
                            :aria-busy="busy"
                            data-testid="claim-document-upload"
                        >
                            <ButtonSpinner v-if="busy" />
                            {{ file ? t('listing.claim.uploadContinue') : t('listing.claim.continue') }}
                        </button>
                    </div>
                </form>

                <section
                    v-else
                    class="card flex flex-col gap-4 p-5 shadow-card landscape:p-6"
                    data-testid="claim-review"
                >
                    <h2 class="text-xl font-bold text-primary-text">
                        {{ t('listing.claim.reviewHeading') }}
                    </h2>
                    <dl class="m-0 grid gap-3 text-sm landscape:grid-cols-2">
                        <div>
                            <dt class="field-label">
                                {{ t('listing.claim.name') }}
                            </dt>
                            <dd class="m-0">
                                {{ claim.claimantName }} · {{ claim.claimantTitle }}
                            </dd>
                        </div>
                        <div>
                            <dt class="field-label">
                                {{ t('listing.claim.documentKind') }}
                            </dt>
                            <dd class="m-0">
                                {{ claim.documentKind ? t(`${documentKindKey(claim.documentKind)}.name`) : '' }}
                            </dd>
                        </div>
                    </dl>
                    <ClaimContactNotice :claim="claim" />
                    <div class="flex flex-wrap gap-2">
                        <button
                            type="button"
                            class="btn btn-primary"
                            :disabled="busy || !canSubmitClaim(claim)"
                            :aria-busy="busy"
                            data-testid="claim-submit"
                            @click="submit"
                        >
                            <ButtonSpinner v-if="busy" />
                            {{ t('listing.claim.send') }}
                        </button>
                    </div>
                </section>
            </template>

            <!-- Sent: the contact check, then a moderator's decision. -->
            <section
                v-else-if="claim.status === ListingClaimStatus.Pending"
                class="card flex flex-col gap-4 p-5 shadow-card landscape:p-6"
                data-testid="claim-pending"
            >
                <h2 class="text-xl font-bold text-primary-text">
                    {{ t('listing.claim.pendingHeading') }}
                </h2>
                <p class="m-0 text-primary-text-muted">
                    {{ t('listing.claim.pendingHelp', { date: formatDate(claim.submittedAt) }) }}
                </p>
                <ClaimContactNotice :claim="claim" />
                <button
                    v-if="canEmailContactCode(claim)"
                    type="button"
                    class="btn self-start"
                    :class="claim.contactCodeEmailedAt ? 'btn-secondary btn-sm' : 'btn-primary'"
                    :disabled="busy"
                    :aria-busy="busy"
                    data-testid="claim-email-code"
                    @click="emailCode"
                >
                    <ButtonSpinner v-if="busy" />
                    {{ claim.contactCodeEmailedAt ? t('listing.contact.emailAgain') : t('listing.contact.emailButton') }}
                </button>
                <form
                    v-if="awaitsContactCode(claim) && claim.contactCodeAttemptsLeft > 0"
                    class="flex flex-col gap-2"
                    data-testid="claim-code-form"
                    @submit.prevent="confirmCode"
                >
                    <label
                        class="field-label"
                        for="claim-code"
                    >{{ t('listing.claim.codeLabel') }}</label>
                    <div class="flex gap-2">
                        <input
                            id="claim-code"
                            v-model="code"
                            class="field w-40 text-center font-mono text-lg tracking-widest"
                            inputmode="numeric"
                            autocomplete="one-time-code"
                            pattern="[0-9０-９]{6}"
                            maxlength="6"
                            required
                            data-testid="claim-code"
                        >
                        <button
                            type="submit"
                            class="btn btn-primary"
                            :disabled="busy"
                            :aria-busy="busy"
                            data-testid="claim-code-submit"
                        >
                            <ButtonSpinner v-if="busy" />
                            {{ t('listing.claim.codeSubmit') }}
                        </button>
                    </div>
                    <span class="field-hint">
                        {{ t('listing.claim.codeAttempts', { count: claim.contactCodeAttemptsLeft }) }}
                    </span>
                </form>
                <p
                    v-else-if="awaitsContactCode(claim)"
                    class="field-error"
                    role="alert"
                >
                    {{ t('listing.errors.codeLocked') }}
                </p>
            </section>

            <section
                v-else-if="claim.status === ListingClaimStatus.Approved"
                class="card flex flex-col gap-3 p-5 shadow-card"
                data-testid="claim-approved"
            >
                <h2 class="text-xl font-bold text-primary-text">
                    {{ t('listing.claim.approvedHeading') }}
                </h2>
                <p class="m-0 text-primary-text-muted">
                    {{ t('listing.claim.approvedHelp') }}
                </p>
                <NuxtLink
                    :to="`/${encodeURIComponent(claim.facilityId)}?tab=listing`"
                    class="btn btn-primary self-start"
                    data-testid="claim-open-listing"
                >
                    {{ t('listing.claim.openListing') }}
                </NuxtLink>
            </section>

            <section
                v-else
                class="card flex flex-col gap-3 p-5 shadow-card"
                data-testid="claim-closed"
            >
                <h2 class="text-xl font-bold text-primary-text">
                    {{ claim.status === ListingClaimStatus.Rejected
                        ? t('listing.claim.rejectedHeading')
                        : t('listing.claim.withdrawnHeading') }}
                </h2>
                <p
                    v-if="claim.decisionNote"
                    class="m-0 rounded-lg bg-accent-bg/40 p-3 whitespace-pre-line text-primary-text"
                    data-testid="claim-decision-note"
                >
                    {{ claim.decisionNote }}
                </p>
                <NuxtLink
                    :to="{ path: '/claim', query: { facility: claim.facilityId } }"
                    class="btn btn-secondary self-start"
                >
                    {{ t('listing.claim.startAgain') }}
                </NuxtLink>
            </section>

            <button
                v-if="claim.status === ListingClaimStatus.Draft || claim.status === ListingClaimStatus.Pending"
                type="button"
                class="btn btn-ghost btn-sm self-start text-primary-text-muted"
                :disabled="busy"
                data-testid="claim-withdraw"
                @click="askWithdraw"
            >
                {{ t('listing.claim.withdraw') }}
            </button>
        </template>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import { ListingClaimStatus, type ListingClaim, type ListingClaimDocumentKind } from '@findadoc/graphql'
import { navigateTo, useHead, useRoute } from '#imports'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import ClaimContactNotice from '~/components/listing/ClaimContactNotice.vue'
import {
    CLAIM_STEPS,
    awaitsContactCode,
    canEmailContactCode,
    canSubmitClaim,
    claimDocumentProblem,
    completedClaimSteps,
    nextClaimStep,
    visibleClaimStep,
    type ClaimStep
} from '~/utils/listingClaimSteps'
import { listingErrorMessage } from '~/utils/listingErrors'
import { CLAIM_DOCUMENT_KINDS, claimStatusKey, documentKindKey } from '~/utils/listingLabels'
import {
    confirmContactCode,
    emailContactCode,
    fetchMyClaim,
    type ListingResult,
    submitListingClaim,
    updateListingClaim,
    uploadClaimDocument,
    withdrawListingClaim
} from '~/utils/listingQuery'

/**
 * `/claim/{claimId}`: one claim, step by step (apps/server/docs/listing-claims.md). A draft walks
 * through who you are and one document, then sends. While a sent claim waits, the claimant has a
 * code emailed to the listing's email and types it here; without one, a moderator calls the
 * listing's phone with the code. A sign-in email on the clinic website's domain needs neither.
 */
const { t, locale } = useI18n()
const route = useRoute()
const toast = useAppToast()

const claimId = computed(() => String(route.params.claimId ?? ''))
const claim = ref<ListingClaim | null>(null)
const loading = ref(true)
const busy = ref(false)

const claimantName = ref('')
const claimantTitle = ref('')
const attest = ref(false)
const documentKind = ref<ListingClaimDocumentKind | null>(null)
const file = ref<File | null>(null)
const code = ref('')

const facilityName = computed(() => claim.value === null
    ? ''
    : isJapaneseLocale(locale.value) ? claim.value.facilityNameJa : claim.value.facilityNameEn)
const done = computed(() => claim.value === null ? new Set<ClaimStep>() : completedClaimSteps(claim.value))
const step = computed(() => claim.value === null ? 'details' : visibleClaimStep(claim.value, route.query.step))
const fileProblem = computed(() => file.value === null ? null : claimDocumentProblem(file.value))

function isReachable(item: ClaimStep): boolean {
    return claim.value !== null && CLAIM_STEPS.indexOf(item) <= CLAIM_STEPS.indexOf(nextClaimStep(claim.value))
}

function stepClass(item: ClaimStep): string {
    if (step.value === item) {
        return 'border-primary font-semibold text-primary'
    }
    return done.value.has(item) ? 'border-primary/50 text-primary-text' : 'border-accent-bg text-primary-text-muted'
}

function formatDate(value: string | null | undefined): string {
    return value ? new Date(value).toLocaleDateString(locale.value, { dateStyle: 'medium' }) : ''
}

function show(loaded: ListingClaim | null): void {
    claim.value = loaded
    claimantName.value = loaded?.claimantName ?? ''
    claimantTitle.value = loaded?.claimantTitle ?? ''
    attest.value = loaded?.attested ?? false
    documentKind.value = loaded?.documentKind ?? null
    file.value = null
}

async function load(): Promise<void> {
    loading.value = true
    show(claimId.value === '' ? null : await fetchMyClaim(claimId.value))
    loading.value = false
}

async function goTo(next: ClaimStep): Promise<void> {
    await navigateTo({ query: { step: next } })
}

/** Runs one claim call; on success shows the returned claim and moves to `next`, when given. */
async function run(action: () => Promise<ListingResult<ListingClaim>>, next?: ClaimStep): Promise<boolean> {
    if (busy.value) {
        return false
    }
    busy.value = true
    const result = await action()
    busy.value = false
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return false
    }
    show(result.data)
    if (next !== undefined) {
        await goTo(next)
    }
    return true
}

async function saveDetails(): Promise<void> {
    await run(() => updateListingClaim({
        claimId: claimId.value,
        claimantName: claimantName.value.trim(),
        claimantTitle: claimantTitle.value.trim(),
        attest: attest.value
    }), 'document')
}

function onFile(event: Event): void {
    const input = event.target
    file.value = input instanceof HTMLInputElement ? input.files?.[0] ?? null : null
}

async function uploadDocument(): Promise<void> {
    const chosen = file.value
    const kind = documentKind.value
    if (chosen === null) {
        // Nothing new chosen: keep the attached document and move on.
        if (claim.value?.hasDocument) {
            await goTo('review')
        }
        return
    }
    if (kind === null || fileProblem.value !== null) {
        return
    }
    await run(() => uploadClaimDocument(claimId.value, kind, chosen), 'review')
}

async function submit(): Promise<void> {
    if (await run(() => submitListingClaim(claimId.value))) {
        toast.success(t('listing.claim.sent'))
        await navigateTo({ query: {} })
    }
}

/** The code as ASCII digits: a Japanese keyboard may type full-width ones. */
function asciiDigits(value: string): string {
    return value.trim().replace(/[０-９]/g, digit => String.fromCharCode(digit.charCodeAt(0) - 0xFEE0))
}

async function emailCode(): Promise<void> {
    if (await run(() => emailContactCode(claimId.value))) {
        toast.success(t('listing.contact.emailSent'))
    }
}

async function confirmCode(): Promise<void> {
    if (await run(() => confirmContactCode(claimId.value, asciiDigits(code.value)))) {
        code.value = ''
        toast.success(t('listing.claim.codeConfirmed'))
    } else {
        // The count of tries left changed.
        await load()
    }
}

function askWithdraw(): void {
    const label = t('listing.claim.withdraw')
    toast.warning(t('listing.claim.withdrawConfirm'), {
        duration: Number.POSITIVE_INFINITY,
        action: {
            label,
            altText: label,
            onClick: () => {
                void run(() => withdrawListingClaim(claimId.value))
            }
        }
    })
}

watch(claimId, () => {
    void load()
}, { immediate: true })

useHead(() => ({ title: facilityName.value === '' ? t('listing.claim.eyebrow') : facilityName.value }))
</script>
