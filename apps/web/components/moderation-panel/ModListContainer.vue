<template>
    <ModerationDataTable
        :column-storage-key="columnStorageKey"
        :columns="columns"
        :rows="rows"
        :empty-label="emptyLabel"
        :loading="listLoading"
        :search="listSearchQuery"
        :offset="offset"
        :total-items="totalItems"
        :page-size="pageSize"
        :sort="sort"
        :selectable="bulkSelectable"
        :selected-ids="selectedIds"
        :selected-names="selectedNames"
        :page-selection="pageSelection"
        :pending="bulkPending"
        :results="bulkResultLines"
        @update:search="listSearchQuery = $event"
        @update:offset="onOffset"
        @update:page-size="onPageSize"
        @sort="onSort"
        @toggle-row="toggleRow"
        @toggle-page="togglePage"
        @open="openRow"
        @reject="confirmBulkReject"
    />
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { HealthcareProfessional, Submission } from '@findadoc/graphql'
import { SelectedModerationListView, useModerationSubmissionsStore } from '~/stores/moderationSubmissionsStore'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import { formatToReadableDate } from '~/utils/dateUtils'
import {
    bulkSelectableRows,
    pageSelectionState,
    type ModerationTableBadge,
    type ModerationTableColumn,
    type ModerationTableRow
} from '~/utils/moderationTable'
import {
    isCorrection,
    MODERATION_PILL_LABEL_KEYS,
    moderationPills,
    otherOpenReportsOnClinic
} from '~/utils/moderationSubmissionStatus'
import { CORRECTION_REASON_OPTIONS } from '~/utils/facilityCorrection'
import { isBulkRejectable, runBulkSubmissionAction } from '~/utils/moderationTable'
import { sentenceKeyForServerCode, translatedFormError } from '~/utils/formErrorMessage'
import { isArchived, isHidden } from '~/utils/archive'

const { t } = useI18n()

const modSubmissionsStore = useModerationSubmissionsStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()
const facilitiesStore = useFacilitiesStore()

const selectedSubmissions = ref<Record<string, string>>({})
const bulkPending = ref(false)
const bulkResultLines = ref<{ id: string, text: string }[]>([])

const healthcareProfessionalsModerationListViewChosen = computed(() => modSubmissionsStore.selectedModerationListViewChosen
  === SelectedModerationListView.HealthcareProfessionals)

const facilitiesModerationListViewChosen = computed(() => modSubmissionsStore.selectedModerationListViewChosen
  === SelectedModerationListView.Facilities)

const submissionsModerationListViewChosen = computed(() => modSubmissionsStore.selectedModerationListViewChosen
  === SelectedModerationListView.Submissions)

// Bulk selection is for declining spam and test submissions. Only open listings can be ticked,
// so a page with none of them, such as User feedback or Declined, has no selection column.
const bulkSelectable = computed(() => submissionsModerationListViewChosen.value
  && bulkSelectableRows(rows.value).length > 0)

const columnStorageKey = computed(() => {
    if (facilitiesModerationListViewChosen.value) {
        return 'facilities'
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return 'healthcare-professionals'
    }
    return 'submissions'
})

const columns = computed((): ModerationTableColumn[] => {
    if (facilitiesModerationListViewChosen.value) {
        return [
            { id: 'englishName', label: t('moderationTable.englishName'), sortField: 'nameEn' },
            { id: 'japaneseName', label: t('moderationTable.japaneseName'), sortField: 'nameJa' },
            { id: 'created', label: t('modListContainerItem.createdDate'), sortField: 'createdDate' },
            { id: 'updated', label: t('modListContainerItem.updatedDate'), sortField: 'updatedDate' }
        ]
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return [
            { id: 'name', label: t('moderationTable.name') },
            { id: 'facility', label: t('moderationTable.facility') },
            { id: 'created', label: t('modListContainerItem.createdDate'), sortField: 'createdDate' },
            { id: 'updated', label: t('modListContainerItem.updatedDate'), sortField: 'updatedDate' }
        ]
    }
    return [
        { id: 'name', label: t('moderationTable.name'), sortField: 'healthcareProfessionalName' },
        { id: 'facility', label: t('moderationTable.facility') },
        { id: 'status', label: t('moderationTable.status') },
        { id: 'created', label: t('modListContainerItem.createdDate'), sortField: 'createdDate' },
        { id: 'updated', label: t('modListContainerItem.updatedDate'), sortField: 'updatedDate' }
    ]
})

const rows = computed((): ModerationTableRow[] => {
    if (facilitiesModerationListViewChosen.value) {
        return facilitiesStore.filteredFacilityData.map((facility, index) => ({
            id: facility.id,
            href: `/my-page/edit-facility/${facility.id}`,
            testId: `mod-facility-list-item-${index + 1}`,
            linkColumn: 'englishName',
            badges: [...archivedBadges(facility), ...hiddenBadges(facility)],
            cells: {
                englishName: facility.nameEn ?? '',
                japaneseName: facility.nameJa ?? '',
                created: formatToReadableDate(facility.createdDate),
                updated: formatToReadableDate(facility.updatedDate)
            }
        }))
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return healthcareProfessionalsStore.filteredHealthcareProfessionalsData.map((professional, index) => ({
            id: professional.id,
            href: `/my-page/edit-healthcare-professional/${professional.id}`,
            testId: `mod-healthcare-professional-list-item-${index + 1}`,
            linkColumn: 'name',
            badges: archivedBadges(professional),
            cells: {
                name: professionalLabel(professional),
                facility: linkedFacilitiesCell(professional),
                created: formatToReadableDate(professional.createdDate),
                updated: formatToReadableDate(professional.updatedDate)
            }
        }))
    }
    return modSubmissionsStore.filteredSubmissionDataForListComponent.map((submission, index) => ({
        id: submission.id,
        href: `/my-page/edit-submission/${submission.id}`,
        testId: `mod-submission-list-item-${index + 1}`,
        linkColumn: 'name',
        badges: submissionBadges(submission),
        selectable: isBulkRejectable({ ...submission, isCorrection: isCorrection(submission) }),
        cells: {
            name: submissionTitle(submission),
            facility: facilityCell(submission),
            status: '',
            created: formatToReadableDate(submission.createdDate),
            updated: formatToReadableDate(submission.updatedDate)
        }
    }))
})

// Until onMounted asks for the lists, an empty table means "not asked yet", not "no results".
const listsRequested = ref(false)

const listLoading = computed(() => {
    if (!listsRequested.value) {
        return true
    }
    if (facilitiesModerationListViewChosen.value) {
        return facilitiesStore.isListLoading
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return healthcareProfessionalsStore.isListLoading
    }
    return modSubmissionsStore.isListLoading
})

const emptyLabel = computed(() => {
    if (submissionsModerationListViewChosen.value) {
        return t('modPanelSubmissionList.noSubmissions')
    }
    return t('searchResultsList.noResults')
})

const offset = computed(() => {
    if (facilitiesModerationListViewChosen.value) {
        return facilitiesStore.currentOffset
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return healthcareProfessionalsStore.currentOffset
    }
    return modSubmissionsStore.currentOffset
})

const totalItems = computed(() => {
    if (facilitiesModerationListViewChosen.value) {
        return facilitiesStore.totalFacilitiesCount
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return healthcareProfessionalsStore.totalHealthcareProfessionalsCount
    }
    return modSubmissionsStore.totalSubmissionsCount
})

const pageSize = computed(() => {
    if (facilitiesModerationListViewChosen.value) {
        return facilitiesStore.itemsPerPage
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return healthcareProfessionalsStore.itemsPerPage
    }
    return modSubmissionsStore.itemsPerPage
})

const sort = computed(() => {
    if (facilitiesModerationListViewChosen.value) {
        return facilitiesStore.listOrder
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return healthcareProfessionalsStore.listOrder
    }
    return modSubmissionsStore.listOrder
})

const listSearchQuery = computed({
    get() {
        if (facilitiesModerationListViewChosen.value) {
            return facilitiesStore.listSearchQuery
        }
        if (healthcareProfessionalsModerationListViewChosen.value) {
            return healthcareProfessionalsStore.listSearchQuery
        }
        return modSubmissionsStore.submissionSearchQuery
    },
    set(newValue: string) {
        if (facilitiesModerationListViewChosen.value) {
            facilitiesStore.setListSearchQuery(newValue)
            return
        }
        if (healthcareProfessionalsModerationListViewChosen.value) {
            healthcareProfessionalsStore.setListSearchQuery(newValue)
            return
        }
        modSubmissionsStore.setSubmissionSearchQuery(newValue)
    }
})

const selectedIds = computed(() => Object.keys(selectedSubmissions.value))
const selectedNames = computed(() => Object.values(selectedSubmissions.value))
const pageSelection = computed(() => pageSelectionState(
    bulkSelectableRows(rows.value).map(row => row.id),
    new Set(selectedIds.value)
))

watch(
    () => [
        modSubmissionsStore.selectedModerationListViewChosen,
        modSubmissionsStore.selectedSubmissionQueues
    ],
    () => {
        selectedSubmissions.value = {}
        bulkResultLines.value = []
    }
)

onMounted(async () => {
    // Each list sets its own loading flag before its first await, so every view shows Chiko until its rows land.
    const loads = Promise.all([
        modSubmissionsStore.getSubmissions(),
        modSubmissionsStore.fetchStatusCounts(),
        facilitiesStore.loadFacilityList(),
        healthcareProfessionalsStore.loadHealthcareProfessionalList()
    ])
    listsRequested.value = true
    await loads
})

function professionalLabel(professional: HealthcareProfessional): string {
    const name = healthcareProfessionalsStore.displayChosenLocaleForHealthcareProfessional(professional)
    return [name.lastName, name.firstName, name.middleName].filter(part => part).join(' ')
}

/** The clinics a professional works at, by English name, or the Japanese name when there is none. */
function linkedFacilitiesCell(professional: HealthcareProfessional): string {
    return professional.facilityIds
        .map(id => healthcareProfessionalsStore.linkedFacilityNames[id])
        .map(facility => facility?.nameEn || facility?.nameJa || '')
        .filter(name => name)
        .join(', ')
}

/** Archived rows only appear when the moderator asks for them, and they say so. */
function archivedBadges(record: { archivedAt?: string | null }): ModerationTableBadge[] {
    return isArchived(record)
        ? [{ label: t('modDashboardTopbar.archivedBadge'), className: 'bg-warning/80' }]
        : []
}

/** A hidden facility is in the moderator's list but not the public directory, and says so. */
function hiddenBadges(record: { hiddenAt?: string | null }): ModerationTableBadge[] {
    return isHidden(record)
        ? [{ label: t('modDashboardTopbar.hiddenBadge'), className: 'bg-info/80' }]
        : []
}

function submissionBadges(submission: Submission): ModerationTableBadge[] {
    const pills: ModerationTableBadge[] = moderationPills(submission).map(pill => ({
        label: t(MODERATION_PILL_LABEL_KEYS[pill]),
        className: '',
        pill
    }))
    // Other open reports on the same clinic, so the moderator handles them together.
    const others = otherOpenReportsOnClinic(
        submission,
        modSubmissionsStore.openCorrectionCount(submission.correction?.facilityId)
    )
    return others > 0
        ? [...pills, { label: t('modListContainerItem.moreReportsOnClinic', { count: others }), className: 'bg-info/80' }]
        : pills
}

/** A listing names the professional. A correction names what the visitor says is wrong (#22). */
function submissionTitle(submission: Submission): string {
    if (!isCorrection(submission)) {
        return submission.healthcareProfessionalName
    }
    const reasons = submission.correction?.reasons ?? []
    const labels = CORRECTION_REASON_OPTIONS
        .filter(option => reasons.includes(option.reason))
        .map(option => t(option.labelKey))
    return labels.join(', ') || t('modListContainerItem.feedbackSubmission')
}

function facilityCell(submission: Submission): string {
    const facility = modSubmissionsStore.submissionFacilityName(submission)
    return facility?.nameEn || facility?.nameJa || ''
}

function onOffset(nextOffset: number) {
    if (facilitiesModerationListViewChosen.value) {
        facilitiesStore.setOffset(nextOffset)
        return
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        healthcareProfessionalsStore.setOffset(nextOffset)
        return
    }
    modSubmissionsStore.setOffset(nextOffset)
}

function onPageSize(nextPageSize: number) {
    if (facilitiesModerationListViewChosen.value) {
        facilitiesStore.setItemsPerPage(nextPageSize)
        facilitiesStore.setOffset(0)
        return
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        healthcareProfessionalsStore.setItemsPerPage(nextPageSize)
        healthcareProfessionalsStore.setOffset(0)
        return
    }
    modSubmissionsStore.setItemsPerPage(nextPageSize)
    modSubmissionsStore.setOffset(0)
}

function onSort(field: string) {
    if (facilitiesModerationListViewChosen.value) {
        facilitiesStore.setListOrder(field)
        return
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        healthcareProfessionalsStore.setListOrder(field)
        return
    }
    modSubmissionsStore.setListOrder(field)
}

function omitSelected(ids: ReadonlySet<string>): Record<string, string> {
    const next: Record<string, string> = {}
    for (const [id, label] of Object.entries(selectedSubmissions.value)) {
        if (!ids.has(id)) {
            next[id] = label
        }
    }
    return next
}

function rowLabel(row: ModerationTableRow): string {
    const label = row.cells[row.linkColumn]
    return label === undefined || label === '' ? row.id : label
}

function toggleRow(row: ModerationTableRow) {
    if (selectedSubmissions.value[row.id] !== undefined) {
        selectedSubmissions.value = omitSelected(new Set([row.id]))
    } else {
        selectedSubmissions.value = {
            ...selectedSubmissions.value,
            [row.id]: rowLabel(row)
        }
    }
    bulkResultLines.value = []
}

function togglePage() {
    if (pageSelection.value === 'all') {
        selectedSubmissions.value = omitSelected(new Set(bulkSelectableRows(rows.value).map(row => row.id)))
    } else {
        const next = { ...selectedSubmissions.value }
        for (const row of bulkSelectableRows(rows.value)) {
            next[row.id] = rowLabel(row)
        }
        selectedSubmissions.value = next
    }
    bulkResultLines.value = []
}

function openRow(row: ModerationTableRow) {
    if (facilitiesModerationListViewChosen.value) {
        facilitiesStore.selectedFacilityId = row.id
        return
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        healthcareProfessionalsStore.selectedHealthcareProfessionalId = row.id
        return
    }
    modSubmissionsStore.selectedSubmissionId = row.id
}

/** Asks first, with the count, because a declined submission leaves the work queue. */
function confirmBulkReject() {
    const count = Object.keys(selectedSubmissions.value).length
    if (count === 0 || bulkPending.value) {
        return
    }
    useNuxtApp().$withConfirmation(async () => {
        // Awaited so the dialog keeps its spinner until every row is done.
        await runBulkReject()
    }, {
        title: t('moderationTable.rejectSelected'),
        message: t('moderationTable.rejectConfirm', count),
        textConfirm: t('moderationTable.rejectSelected'),
        textCancel: t('common.cancel'),
        destructive: true
    })
}

async function runBulkReject() {
    const targets = Object.entries(selectedSubmissions.value).map(([id, label]) => ({ id, label }))
    if (targets.length === 0 || bulkPending.value) {
        return
    }
    bulkPending.value = true
    try {
        const results = await runBulkSubmissionAction(targets, id => modSubmissionsStore.rejectSubmissionById(id))
        bulkResultLines.value = results.map(result => ({
            id: result.id,
            text: result.succeeded
                ? t('moderationTable.rowRejected', { name: result.label })
                : t('moderationTable.rowFailed', {
                    name: result.label,
                    reason: translatedFormError(t, sentenceKeyForServerCode(result.errorCode))
                })
        }))
        selectedSubmissions.value = omitSelected(new Set(
            results.filter(result => result.succeeded).map(result => result.id)
        ))
        await modSubmissionsStore.fetchStatusCounts()
        await modSubmissionsStore.getSubmissions()
    } finally {
        bulkPending.value = false
    }
}
</script>
