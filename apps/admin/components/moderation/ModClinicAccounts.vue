<template>
    <section
        class="relative flex flex-col md:h-full md:min-h-0"
        data-testid="mod-clinic-accounts"
    >
        <p class="max-w-2xl shrink-0 px-3 pt-3 text-sm text-primary-text-muted">
            {{ t('modListTopbar.clinicAccountsHelp') }}
        </p>
        <ModerationDataTable
            column-storage-key="clinic-accounts"
            :columns="columns"
            :rows="pageRows"
            :empty-label="t('modListTopbar.noBookingClinics')"
            :loading="clinics === undefined"
            :error="clinics === null ? t('modListTopbar.clinicsLoadError') : ''"
            :search="search"
            :offset="offset"
            :total-items="filtered.length"
            :page-size="pageSize"
            :sort="sort"
            :selectable="false"
            :selected-ids="[]"
            :selected-names="[]"
            page-selection="none"
            :pending="false"
            :results="[]"
            @update:search="setSearch"
            @update:offset="offset = $event"
            @update:page-size="setPageSize"
            @sort="toggleSort"
            @retry="load"
            @clear-search="setSearch('')"
        />
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from '#imports'
import { fetchClinicAccounts, type ClinicAccount } from '~/utils/clinicAccounts'
import { clinicAccountPath } from '~/utils/moderationRoutes'
import {
    DEFAULT_MODERATION_PAGE_SIZE,
    type ListOrder,
    type ModerationTableColumn,
    type ModerationTableRow
} from '~/utils/moderationTable'

/**
 * Every clinic with a booking account, in the same table as the other admin lists. The API returns
 * them all at once, so search, sort, and pages run here.
 */
const { t, locale } = useI18n()
// undefined while the request is in flight, null when it failed.
const clinics = ref<ClinicAccount[] | null | undefined>(undefined)
const search = ref('')
const offset = ref(0)
const pageSize = ref<number>(DEFAULT_MODERATION_PAGE_SIZE)
const sort = ref<ListOrder>({ field: 'clinicName', direction: 'asc' })

const columns = computed<ModerationTableColumn[]>(() => [
    { id: 'clinicName', label: t('moderationTable.name'), sortField: 'clinicName' },
    { id: 'facilityId', label: t('moderationTable.facilityId') }
])

const filtered = computed(() => {
    const query = search.value.trim().toLocaleLowerCase()
    const matching = (clinics.value ?? []).filter(clinic => query === ''
      || clinic.clinicName.toLocaleLowerCase().includes(query)
      || clinic.facilityId.toLocaleLowerCase().includes(query))
    const direction = sort.value.direction === 'asc' ? 1 : -1
    return [...matching].sort((a, b) => direction * a.clinicName.localeCompare(b.clinicName, locale.value))
})

const pageRows = computed<ModerationTableRow[]>(() => filtered.value
    .slice(offset.value, offset.value + pageSize.value)
    .map(clinic => ({
        id: clinic.facilityId,
        href: clinicAccountPath(clinic.facilityId),
        testId: `mod-clinic-account-link-${clinic.facilityId}`,
        linkColumn: 'clinicName',
        cells: { clinicName: clinic.clinicName, facilityId: clinic.facilityId },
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

function toggleSort() {
    sort.value = { field: 'clinicName', direction: sort.value.direction === 'asc' ? 'desc' : 'asc' }
}

async function load() {
    clinics.value = undefined
    clinics.value = await fetchClinicAccounts()
}

onMounted(load)
</script>
