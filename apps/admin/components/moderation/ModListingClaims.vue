<template>
    <section
        class="relative flex flex-col md:h-full md:min-h-0"
        data-testid="mod-listing-claims"
    >
        <div class="flex shrink-0 flex-col gap-3 px-3 pt-3">
            <p class="m-0 max-w-2xl text-sm text-primary-text-muted">
                {{ t('verification.claims.help') }}
            </p>
            <div>
                <FilterChip
                    :model-value="[status]"
                    :items="statusItems"
                    :label="t('verification.claims.statusFilter')"
                    :default-value="[DEFAULT_CLAIM_STATUS]"
                    test-id="mod-claims-status-filter"
                    @update:model-value="setStatus"
                />
            </div>
        </div>
        <ModerationDataTable
            column-storage-key="listing-claims"
            :columns="columns"
            :rows="pageRows"
            :empty-label="t('verification.claims.empty')"
            :loading="claims === undefined"
            :error="claims === null ? t('verification.loadError') : ''"
            :search="search"
            :offset="offset"
            :total-items="filtered.length"
            :page-size="pageSize"
            :sort="null"
            :selectable="false"
            :selected-ids="[]"
            :selected-names="[]"
            page-selection="none"
            :pending="false"
            :results="[]"
            @update:search="setSearch"
            @update:offset="offset = $event"
            @update:page-size="setPageSize"
            @retry="load"
            @clear-search="setSearch('')"
        />
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '#imports'
import type { ListingClaimReview } from '@findadoc/graphql'
import { formatToReadableDate } from '@findadoc/web-base/utils/dateUtils'
import FilterChip from '~/components/common/FilterChip.vue'
import ModerationDataTable from '~/components/moderation/ModerationDataTable.vue'
import {
    CLAIM_STATUS_FILTERS,
    claimStatusKey,
    DEFAULT_CLAIM_STATUS,
    isClaimStatusFilter,
    type ClaimStatusFilter
} from '~/utils/listingVerification'
import { fetchListingClaims } from '~/utils/listingVerificationApi'
import { listingClaimPath } from '~/utils/moderationRoutes'
import { DEFAULT_MODERATION_PAGE_SIZE, type ModerationTableColumn, type ModerationTableRow } from '~/utils/moderationTable'

/**
 * Listing claims, oldest first as the API sends them, so the longest wait is on top. Pending is the
 * queue; the other statuses are there to look a claim up. Search and pages run here.
 */
const { t, locale } = useI18n()
// The filter stays while a moderator opens a claim and comes back.
const status = useState<ClaimStatusFilter>('listingClaimStatus', () => DEFAULT_CLAIM_STATUS)
// undefined while the request is in flight, null when it failed.
const claims = ref<ListingClaimReview[] | null | undefined>(undefined)
const search = ref('')
const offset = ref(0)
const pageSize = ref<number>(DEFAULT_MODERATION_PAGE_SIZE)

const statusItems = computed(() => CLAIM_STATUS_FILTERS.map(value => ({ value, label: t(claimStatusKey(value)) })))

const columns = computed<ModerationTableColumn[]>(() => [
    { id: 'clinic', label: t('verification.claims.clinic') },
    { id: 'claimant', label: t('verification.claims.claimant') },
    { id: 'contact', label: t('verification.claims.contact') },
    { id: 'sent', label: t('verification.claims.sent') }
])

function claimantText(review: ListingClaimReview): string {
    return [review.claim.claimantName, review.claim.claimantTitle]
        .map(part => part?.trim() ?? '')
        .filter(part => part !== '')
        .join(' · ')
}

function clinicText(review: ListingClaimReview): string {
    return [review.claim.facilityNameEn, review.claim.facilityNameJa]
        .map(part => part.trim())
        .filter(part => part !== '')
        .join(' · ')
}

const filtered = computed(() => {
    const query = search.value.trim().toLocaleLowerCase()
    return (claims.value ?? []).filter(review => query === ''
      || clinicText(review).toLocaleLowerCase().includes(query)
      || claimantText(review).toLocaleLowerCase().includes(query)
      || review.email.toLocaleLowerCase().includes(query))
})

const pageRows = computed<ModerationTableRow[]>(() => filtered.value
    .slice(offset.value, offset.value + pageSize.value)
    .map(review => ({
        id: review.claim.id,
        href: listingClaimPath(review.claim.id),
        testId: `mod-claim-link-${review.claim.id}`,
        linkColumn: 'clinic',
        cells: {
            clinic: clinicText(review) || review.claim.facilityId,
            claimant: claimantText(review) || t('verification.notGiven'),
            contact: review.claim.contactVerified
                ? t('verification.claims.contactVerified')
                : t('verification.claims.contactNeedsCall'),
            sent: formatToReadableDate(review.claim.submittedAt ?? review.claim.createdDate, locale.value)
        },
        badges: []
    })))

function setSearch(value: string) {
    search.value = value
    offset.value = 0
}

function setPageSize(value: number) {
    pageSize.value = value
    offset.value = 0
}

// The chip clears when the picked status is clicked again: that is the default queue.
function setStatus(selection: string[]) {
    const next = selection[0]
    status.value = isClaimStatusFilter(next) ? next : DEFAULT_CLAIM_STATUS
    offset.value = 0
    void load()
}

let loads = 0

async function load() {
    const current = ++loads
    claims.value = undefined
    const result = await fetchListingClaims(status.value)
    if (current === loads) {
        claims.value = result.ok ? result.data : null
    }
}

onMounted(load)
</script>
