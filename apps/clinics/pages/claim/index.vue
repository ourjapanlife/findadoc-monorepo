<template>
    <div
        class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 md:p-6"
        data-testid="claim-search"
    >
        <header class="flex flex-col gap-2">
            <p class="eyebrow">
                {{ t('listing.claim.eyebrow') }}
            </p>
            <h1 class="page-title-sm">
                {{ t('listing.claim.searchHeading') }}
            </h1>
            <p class="m-0 text-primary-text-muted">
                {{ t('listing.claim.searchIntro') }}
            </p>
        </header>

        <ol class="m-0 grid list-none gap-3 p-0 landscape:grid-cols-3">
            <li
                v-for="(step, index) in overview"
                :key="step"
                class="card flex flex-col gap-1 p-4"
            >
                <span class="text-sm font-semibold text-primary">{{ index + 1 }}</span>
                <span class="font-semibold text-primary-text">{{ t(`listing.claim.overview.${step}.title`) }}</span>
                <span class="text-sm text-primary-text-muted">{{ t(`listing.claim.overview.${step}.body`) }}</span>
            </li>
        </ol>

        <form
            class="flex flex-col gap-2"
            role="search"
            @submit.prevent="search"
        >
            <label
                class="field-label"
                for="claim-search-query"
            >{{ t('listing.claim.searchLabel') }}</label>
            <div class="flex gap-2">
                <input
                    id="claim-search-query"
                    v-model="query"
                    type="search"
                    class="field flex-1"
                    minlength="2"
                    maxlength="100"
                    required
                    :placeholder="t('listing.claim.searchPlaceholder')"
                    data-testid="claim-search-query"
                >
                <button
                    type="submit"
                    class="btn btn-primary"
                    :disabled="searching"
                    :aria-busy="searching"
                    data-testid="claim-search-submit"
                >
                    <ButtonSpinner v-if="searching" />
                    {{ t('listing.claim.searchButton') }}
                </button>
            </div>
        </form>

        <p
            v-if="searchFailed"
            class="field-error"
            role="alert"
        >
            {{ t('clinicDashboard.loadError') }}
        </p>
        <p
            v-else-if="results !== null && results.length === 0"
            class="text-primary-text-muted"
            data-testid="claim-search-empty"
        >
            {{ t('listing.claim.noResults') }}
        </p>
        <ul
            v-else-if="results !== null"
            class="m-0 flex list-none flex-col gap-2 p-0"
            aria-live="polite"
        >
            <li
                v-for="facility in results"
                :key="facility.id"
                class="flex flex-col gap-3 rounded-lg border border-accent-bg bg-secondary-bg p-4
                    landscape:flex-row landscape:items-center landscape:justify-between"
                :data-testid="`claim-result-${facility.id}`"
            >
                <div class="flex flex-col">
                    <span class="font-semibold text-primary-text">{{ displayName(facility) }}</span>
                    <span class="text-sm text-primary-text-muted">{{ place(facility) }}</span>
                </div>
                <button
                    type="button"
                    class="btn btn-secondary btn-sm shrink-0"
                    :disabled="startingId !== null"
                    :aria-busy="startingId === facility.id"
                    :data-testid="`claim-start-${facility.id}`"
                    @click="start(facility.id)"
                >
                    <ButtonSpinner v-if="startingId === facility.id" />
                    {{ t('listing.claim.thisIsMine') }}
                </button>
            </li>
        </ul>

        <p class="m-0 text-sm text-primary-text-muted">
            {{ t('listing.claim.notListed') }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isJapaneseLocale } from '@findadoc/web-base/utils/activeLocale'
import type { Facility } from '@findadoc/graphql'
import { navigateTo, useHead, useRoute } from '#imports'
import ButtonSpinner from '@findadoc/web-base/components/common/ButtonSpinner.vue'
import { useAppToast } from '@findadoc/web-base/composables/useAppToast'
import { listingErrorMessage } from '~/utils/listingErrors'
import { fetchFacility, searchClaimableClinics, startListingClaim } from '~/utils/listingQuery'

/**
 * `/claim`: find the clinic and start a claim. The clinic page on findadoc.jp links here with
 * `?facility={id}`, which shows that clinic at once.
 */
const { t, locale } = useI18n()
const route = useRoute()
const toast = useAppToast()

const overview = ['who', 'document', 'call'] as const
const query = ref('')
const results = ref<Facility[] | null>(null)
const searching = ref(false)
const searchFailed = ref(false)
const startingId = ref<string | null>(null)

function displayName(facility: Facility): string {
    return isJapaneseLocale(locale.value) ? facility.nameJa : facility.nameEn
}

function place(facility: Facility): string {
    const address = facility.contact.address
    if (address === null || address === undefined) {
        return ''
    }
    return isJapaneseLocale(locale.value)
        ? `${address.prefectureJa}${address.cityJa}`
        : `${address.cityEn}, ${address.prefectureEn}`
}

async function search(): Promise<void> {
    if (searching.value || query.value.trim().length < 2) {
        return
    }
    searching.value = true
    const found = await searchClaimableClinics(query.value)
    searching.value = false
    searchFailed.value = found === null
    results.value = found
}

async function start(facilityId: string): Promise<void> {
    if (startingId.value !== null) {
        return
    }
    startingId.value = facilityId
    const result = await startListingClaim(facilityId)
    startingId.value = null
    if (!result.ok) {
        toast.error(listingErrorMessage(result.errorCode, t))
        return
    }
    await navigateTo(`/claim/${encodeURIComponent(result.data.id)}`)
}

async function loadLinkedFacility(): Promise<void> {
    const facilityId = typeof route.query.facility === 'string' ? route.query.facility : ''
    if (facilityId === '') {
        return
    }
    const facility = await fetchFacility(facilityId)
    if (facility !== null) {
        results.value = [facility]
    }
}

void loadLinkedFacility()

useHead(() => ({ title: t('listing.claim.searchHeading') }))
</script>
