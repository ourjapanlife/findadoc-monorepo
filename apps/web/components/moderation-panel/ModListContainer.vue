<template>
    <ModerationDataTable
        :column-storage-key="viewKey"
        :columns="columns"
        :rows="rows"
        :empty-label="emptyLabel"
        :loading="listLoading"
        :error="listErrorMessage"
        :search="activeList.state().search"
        :offset="activeList.state().offset"
        :total-items="activeList.total()"
        :page-size="activeList.state().pageSize"
        :sort="activeList.state().order"
        :selectable="bulkSelectable"
        :selected-ids="selectedIds"
        :selected-names="selectedNames"
        :page-selection="pageSelection"
        :pending="bulkPending"
        :results="bulkResultLines"
        @update:search="activeList.setSearch($event)"
        @update:offset="activeList.setOffset($event)"
        @update:page-size="activeList.setPageSize($event)"
        @sort="activeList.sort($event)"
        @toggle-row="toggleRow"
        @toggle-page="togglePage"
        @open="row => activeList.open(row.id)"
        @reject="confirmBulkReject"
        @retry="loadActiveList(true)"
        @clear-search="activeList.setSearch('')"
    />
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
    FacilityVerificationStatus,
    LicenseReviewStatus,
    Locale,
    SubmissionQueue,
    type Facility,
    type HealthcareProfessional,
    type Submission
} from '@findadoc/graphql'
import {
    DEFAULT_SUBMISSION_QUEUES,
    SelectedModerationListView,
    useModerationSubmissionsStore
} from '~/stores/moderationSubmissionsStore'
import { useHealthcareProfessionalsStore } from '~/stores/healthcareProfessionalsStore'
import { useFacilitiesStore } from '~/stores/facilitiesStore'
import { useCurrentUserAccessStore } from '~/stores/currentUserAccessStore'
import { useLocaleStore } from '@findadoc/web-base/stores/localeStore'
import { formatToReadableDate } from '@findadoc/web-base/utils/dateUtils'
import {
    bulkSelectableRows,
    pageSelectionState,
    type ModerationTableBadge,
    type ModerationTableColumn,
    type ModerationTableRow
} from '~/utils/moderationTable'
import {
    moderationListQuery,
    moderationListQueryMatches,
    readModerationListQuery,
    withModerationListQuery,
    type ModerationListState
} from '~/utils/moderationListQuery'
import { specialtyMessageKey } from '@findadoc/web-base/utils/hubLabels'
import { isMyPageFormRoute } from '~/utils/moderationUtils'
import {
    isCorrection,
    MODERATION_PILL_LABEL_KEYS,
    moderationPills,
    otherOpenReportsOnClinic
} from '~/utils/moderationSubmissionStatus'
import { CORRECTION_REASON_OPTIONS } from '@findadoc/web-base/utils/facilityCorrection'
import { isBulkRejectable, runBulkSubmissionAction } from '~/utils/moderationTable'
import { sentenceKeyForServerCode, translatedFormError } from '@findadoc/web-base/utils/formErrorMessage'
import { isArchived, isHidden } from '~/utils/archive'

const { t } = useI18n()

const route = useRoute()
const router = useRouter()
const modSubmissionsStore = useModerationSubmissionsStore()
const healthcareProfessionalsStore = useHealthcareProfessionalsStore()
const facilitiesStore = useFacilitiesStore()
const accessStore = useCurrentUserAccessStore()
const localeStore = useLocaleStore()

type ListView = 'submissions' | 'facilities' | 'healthcare-professionals'

/** One list's state and actions, so the table talks to whichever list is shown. */
interface ModerationList {
    state: () => ModerationListState
    total: () => number
    loading: () => boolean
    failed: () => boolean
    errorKey: string
    setSearch: (query: string) => void
    setOffset: (offset: number) => void
    setPageSize: (size: number) => void
    sort: (field: string) => void
    restore: (state: ModerationListState) => void
    load: (withCounts: boolean) => Promise<unknown>
    open: (id: string) => void
}

const LISTS: Record<ListView, ModerationList> = {
    submissions: {
        state: () => ({
            offset: modSubmissionsStore.currentOffset,
            pageSize: modSubmissionsStore.itemsPerPage,
            search: modSubmissionsStore.submissionSearchQuery,
            order: modSubmissionsStore.listOrder,
            queues: modSubmissionsStore.selectedSubmissionQueues
        }),
        total: () => modSubmissionsStore.totalSubmissionsCount,
        loading: () => modSubmissionsStore.isListLoading || modSubmissionsStore.isListSearchPending,
        failed: () => modSubmissionsStore.listError,
        errorKey: 'moderationListErrors.submissions',
        setSearch: query => modSubmissionsStore.setSubmissionSearchQuery(query),
        setOffset: offset => modSubmissionsStore.setOffset(offset),
        setPageSize: size => {
            modSubmissionsStore.setItemsPerPage(size)
            modSubmissionsStore.setOffset(0)
        },
        sort: field => modSubmissionsStore.setListOrder(field),
        restore: state => modSubmissionsStore.restoreListState(state),
        load: withCounts => Promise.all([
            modSubmissionsStore.getSubmissions(),
            withCounts ? modSubmissionsStore.fetchStatusCounts() : Promise.resolve()
        ]),
        open: id => {
            modSubmissionsStore.selectedSubmissionId = id
        }
    },
    facilities: {
        state: () => ({
            offset: facilitiesStore.currentOffset,
            pageSize: facilitiesStore.itemsPerPage,
            search: facilitiesStore.listSearchQuery,
            order: facilitiesStore.listOrder
        }),
        total: () => facilitiesStore.totalFacilitiesCount,
        loading: () => facilitiesStore.isListLoading || facilitiesStore.isListSearchPending,
        failed: () => facilitiesStore.listError,
        errorKey: 'moderationListErrors.facilities',
        setSearch: query => facilitiesStore.setListSearchQuery(query),
        setOffset: offset => facilitiesStore.setOffset(offset),
        setPageSize: size => {
            facilitiesStore.setItemsPerPage(size)
            facilitiesStore.setOffset(0)
        },
        sort: field => facilitiesStore.setListOrder(field),
        restore: state => facilitiesStore.restoreListState(state),
        load: () => facilitiesStore.loadFacilityList(),
        open: id => {
            facilitiesStore.selectedFacilityId = id
        }
    },
    'healthcare-professionals': {
        state: () => ({
            offset: healthcareProfessionalsStore.currentOffset,
            pageSize: healthcareProfessionalsStore.itemsPerPage,
            search: healthcareProfessionalsStore.listSearchQuery,
            order: healthcareProfessionalsStore.listOrder
        }),
        total: () => healthcareProfessionalsStore.totalHealthcareProfessionalsCount,
        loading: () => healthcareProfessionalsStore.isListLoading
          || healthcareProfessionalsStore.isListSearchPending,
        failed: () => healthcareProfessionalsStore.listError,
        errorKey: 'moderationListErrors.professionals',
        setSearch: query => healthcareProfessionalsStore.setListSearchQuery(query),
        setOffset: offset => healthcareProfessionalsStore.setOffset(offset),
        setPageSize: size => {
            healthcareProfessionalsStore.setItemsPerPage(size)
            healthcareProfessionalsStore.setOffset(0)
        },
        sort: field => healthcareProfessionalsStore.setListOrder(field),
        restore: state => healthcareProfessionalsStore.restoreListState(state),
        load: () => healthcareProfessionalsStore.loadHealthcareProfessionalList(),
        open: id => {
            healthcareProfessionalsStore.selectedHealthcareProfessionalId = id
        }
    }
}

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

/** The shown list. It is also the `view` URL value and the column-order storage key. */
const viewKey = computed((): ListView => {
    if (facilitiesModerationListViewChosen.value) {
        return 'facilities'
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return 'healthcare-professionals'
    }
    return 'submissions'
})

const activeList = computed(() => LISTS[viewKey.value])

/**
 * False while an edit or create form's URL is open and the list is still mounted. That URL has no
 * list query, and reading it would reset the page the form returns to.
 */
const routeShowsList = computed(() => !isMyPageFormRoute(route.path))

/** The list the URL names. ModMainContent switches the shown list to it a tick later. */
const routeView = computed((): ListView => {
    const view = route.query.view
    if (view === 'facilities' || view === 'healthcare-professionals') {
        return view
    }
    return 'submissions'
})

/**
 * Queues whose rows all have one status and one kind. Approved and Rejected hold listings and
 * corrections, and User feedback holds new and under-review reports, so they keep the column.
 */
const SINGLE_STATUS_QUEUES: readonly SubmissionQueue[] = [SubmissionQueue.New, SubmissionQueue.ForReview]

// On a single-status queue the Status column would repeat the same pill on every row.
const showsStatusColumn = computed(() => {
    const [onlyQueue, ...others] = modSubmissionsStore.selectedSubmissionQueues
    return onlyQueue === undefined || others.length > 0 || !SINGLE_STATUS_QUEUES.includes(onlyQueue)
})

const columns = computed((): ModerationTableColumn[] => {
    if (facilitiesModerationListViewChosen.value) {
        return [
            { id: 'englishName', label: t('moderationTable.englishName'), sortField: 'nameEn' },
            { id: 'japaneseName', label: t('moderationTable.japaneseName'), sortField: 'nameJa' },
            { id: 'city', label: t('moderationTable.city') },
            { id: 'created', label: t('modListContainerItem.createdDate'), sortField: 'createdDate' },
            { id: 'updated', label: t('modListContainerItem.updatedDate'), sortField: 'updatedDate' }
        ]
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return [
            { id: 'name', label: t('moderationTable.name'), sortField: 'name' },
            { id: 'facility', label: t('moderationTable.facility') },
            { id: 'specialty', label: t('moderationTable.specialty') },
            { id: 'licenseReview', label: t('moderationTable.licenseReview') },
            { id: 'created', label: t('modListContainerItem.createdDate'), sortField: 'createdDate' },
            { id: 'updated', label: t('modListContainerItem.updatedDate'), sortField: 'updatedDate' }
        ]
    }
    return [
        { id: 'name', label: t('moderationTable.name'), sortField: 'healthcareProfessionalName' },
        { id: 'facility', label: t('moderationTable.facility') },
        ...showsStatusColumn.value ? [{ id: 'status', label: t('moderationTable.status') }] : [],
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
            badges: [],
            cellBadges: {
                englishName: [...archivedBadges(facility), ...hiddenBadges(facility)],
                city: unverifiedCityBadges(facility)
            },
            cells: {
                englishName: facility.nameEn ?? '',
                japaneseName: facility.nameJa ?? '',
                city: cityCell(facility),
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
            cellBadges: { name: archivedBadges(professional) },
            cells: {
                name: professionalLabel(professional),
                facility: linkedFacilitiesCell(professional),
                specialty: specialtiesCell(professional),
                licenseReview: licenseReviewCell(professional.licenseReview),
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
        cellBadges: submissionCellBadges(submission),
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

// Until the shown list is asked for, an empty table means "not asked yet", not "no results".
const listsRequested = ref(false)

const listLoading = computed(() => !listsRequested.value || activeList.value.loading())

const listErrorMessage = computed(() => activeList.value.failed() ? t(activeList.value.errorKey) : '')

const QUEUE_EMPTY_KEYS: Record<SubmissionQueue, string> = {
    [SubmissionQueue.New]: 'modPanelSubmissionList.emptyNew',
    [SubmissionQueue.ForReview]: 'modPanelSubmissionList.emptyForReview',
    [SubmissionQueue.Approved]: 'modPanelSubmissionList.emptyApproved',
    [SubmissionQueue.Rejected]: 'modPanelSubmissionList.emptyRejected',
    [SubmissionQueue.UserFeedback]: 'modPanelSubmissionList.emptyUserFeedback'
}

const emptyLabel = computed(() => {
    if (facilitiesModerationListViewChosen.value) {
        return t('moderationTable.emptyFacilities')
    }
    if (healthcareProfessionalsModerationListViewChosen.value) {
        return t('moderationTable.emptyProfessionals')
    }
    const [onlyQueue, ...others] = modSubmissionsStore.selectedSubmissionQueues
    return onlyQueue !== undefined && others.length === 0
        ? t(QUEUE_EMPTY_KEYS[onlyQueue])
        : t('modPanelSubmissionList.emptyQueues')
})

/** The URL query for the shown list's page, search, sort, and queues. */
const listQuery = computed(() => moderationListQuery(activeList.value.state(), DEFAULT_SUBMISSION_QUEUES))

function canReadList(view: ListView): boolean {
    // The API refuses a list without its scope. Until access is known, the list is asked for.
    if (view !== 'submissions' || !accessStore.isLoaded) {
        return true
    }
    return accessStore.hasScope('read:submissions')
}

/** Loads only the shown list. Counts load with it when the submission list is opened. */
async function loadActiveList(withCounts: boolean) {
    const view = viewKey.value
    if (!canReadList(view)) {
        listsRequested.value = true
        return
    }
    const load = LISTS[view].load(withCounts)
    listsRequested.value = true
    await load
}

// The list this mount last loaded. The shown list and the URL change a tick apart, in either order,
// so a view counts as new until it has been loaded with the URL that names it.
let loadedView: ListView | null = null

/** Takes the shown list's state from the URL and loads it, unless the URL already shows it. */
function syncListFromRoute() {
    if (!routeShowsList.value || routeView.value !== viewKey.value) {
        return
    }
    const view = viewKey.value
    const list = LISTS[view]
    const viewChanged = loadedView !== view
    if (!viewChanged && moderationListQueryMatches(route.query, listQuery.value)) {
        return
    }
    loadedView = view
    list.restore(readModerationListQuery(route.query, list.state().pageSize))
    loadActiveList(viewChanged)
}

// The URL leads: a reload, the back button, or a shared link sets the list.
watch(
    () => [viewKey.value, routeView.value, route.query, routeShowsList.value] as const,
    syncListFromRoute
)

// The list follows the moderator's changes into the URL, without a history entry for each one.
watch(listQuery, query => {
    if (!listsRequested.value || !routeShowsList.value || routeView.value !== viewKey.value) {
        return
    }
    modSubmissionsStore.rememberDashboardListQuery(viewKey.value, query)
    if (moderationListQueryMatches(route.query, query)) {
        return
    }
    router.replace({ query: withModerationListQuery(route.query, query) })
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

onMounted(syncListFromRoute)

function professionalLabel(professional: HealthcareProfessional): string {
    const name = healthcareProfessionalsStore.displayChosenLocaleForHealthcareProfessional(professional)
    return [name.lastName, name.firstName, name.middleName].filter(part => part).join(' ')
}

/** The city in the page's language. An online clinic has none. */
function cityCell(facility: Facility): string {
    const city = facility.city
    if (city === null || city === undefined) {
        return ''
    }
    return localeStore.activeLocale.code === Locale.JaJp ? city.nameJa : city.nameEn
}

/** A clinic the city backfill could not place on one municipality waits for a moderator. */
function unverifiedCityBadges(facility: Facility): ModerationTableBadge[] {
    return facility.verificationStatus === FacilityVerificationStatus.UnverifiedLocation
        ? [{
            label: t('moderationTable.unverifiedCity'),
            className: 'bg-warning/80',
            testId: `mod-unverified-city-${facility.id}`
        }]
        : []
}

function specialtiesCell(professional: HealthcareProfessional): string {
    return (professional.specialties ?? [])
        .map(specialty => t(`specialties.${specialtyMessageKey(specialty)}`))
        .join(', ')
}

function licenseReviewCell(status: LicenseReviewStatus | null | undefined): string {
    if (status === LicenseReviewStatus.NeedsReview) {
        return t('moderationTable.licenseNeedsReview')
    }
    return status === LicenseReviewStatus.Confirmed ? t('moderationTable.licenseConfirmed') : ''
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

/** Without the Status column, the notes that are not a status follow the name. */
function submissionCellBadges(submission: Submission): Record<string, ModerationTableBadge[]> {
    return showsStatusColumn.value ? {} : { name: submissionBadges(submission).filter(badge => !badge.pill) }
}

/** A listing names the professional. A correction names what the visitor says is wrong. */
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
