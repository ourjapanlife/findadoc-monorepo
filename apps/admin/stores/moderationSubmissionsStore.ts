import { gql } from 'graphql-request'
import { defineStore } from 'pinia'
import { computed, ref, type Ref } from 'vue'
import { fetchSubmissionsWithCount } from '../utils/graphqlHelpers'
import { submissionSelection } from '@findadoc/web-base/utils/graphqlSelection'
import { SubmissionQueue } from '@findadoc/graphql'
import type { Submission, MutationUpdateSubmissionArgs, Mutation, SubmissionSearchFilters } from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'
import type { ServerResponse } from '@findadoc/web-base/typedefs/serverResponse'
import { usePersistentFilters } from '~/composables/usePersistentFilters'
import { useTranslation } from '@findadoc/web-base/composables/useTranslation'
import { hasServerErrors } from '~/utils/moderationUtils'
import { isCorrection } from '~/utils/moderationSubmissionStatus'
import {
    fetchCorrectionFacilityNames,
    fetchOpenCorrectionCounts,
    fetchSubmissionById,
    type CorrectionFacilityName
} from '~/utils/moderationCorrections'
import type { ModerationListState } from '~/utils/moderationListQuery'
import {
    DEFAULT_MODERATION_PAGE_SIZE,
    loadPageInRange,
    MODERATION_PAGE_SIZES,
    nextListOrder,
    orderByInput,
    type BulkRowOutcome,
    type ListOrder
} from '~/utils/moderationTable'
import { SEARCH_DEBOUNCE_MS } from '@findadoc/web-base/utils/searchDelay'

export enum SelectedModerationListView {
    Facilities = 'FACILITIES',
    HealthcareProfessionals = 'HEALTHCARE_PROFESSIONALS',
    Submissions = 'SUBMISSIONS',
    /** Admins: pick a clinic to set up its account. */
    ClinicAccounts = 'CLINIC_ACCOUNTS'
}

/**
 * The moderation queues, in the order the status chip lists them. The API decides what
 * each holds: New and For review are listings, User feedback is open corrections, and
 * Approved and Declined hold both kinds.
 */
export const SUBMISSION_QUEUES: readonly SubmissionQueue[] = [
    SubmissionQueue.New,
    SubmissionQueue.ForReview,
    SubmissionQueue.Approved,
    SubmissionQueue.Rejected,
    SubmissionQueue.UserFeedback
]

/** The status chip starts on New and Reset goes back to it. A moderator ticks more queues to add them. */
export const DEFAULT_SUBMISSION_QUEUES: readonly SubmissionQueue[] = [SubmissionQueue.New]

type SubmissionQueueCounts = Record<SubmissionQueue, number>

function emptyQueueCounts(): SubmissionQueueCounts {
    return Object.fromEntries(SUBMISSION_QUEUES.map(queue => [queue, 0])) as SubmissionQueueCounts
}

export const useModerationSubmissionsStore = defineStore(
    'modSubmissionsStore',
    () => {
        const submissionsData: Ref<Submission[]> = ref([])
        const selectedModerationListViewChosen: Ref<SelectedModerationListView> = ref(SelectedModerationListView.Submissions)
        const selectedSubmissionId: Ref<string> = ref('')
        const selectedSubmissionData: Ref<Submission | undefined> = ref()
        // The server filters and pages the list, so the loaded page is what the table shows.
        const filteredSubmissionDataForListComponent = computed(() => submissionsData.value)
        const submissionSearchQuery: Ref<string> = ref('')
        const didMutationFail: Ref<boolean> = ref(false)
        // The status chip. Not kept between visits: a filter left on from an earlier visit looked
        // like an empty queue.
        const selectedSubmissionQueues: Ref<SubmissionQueue[]> = ref([...DEFAULT_SUBMISSION_QUEUES])
        const statusTotalCounts: Ref<SubmissionQueueCounts> = ref(emptyQueueCounts())
        // A correction row stores only the facility id. The list shows the clinic's name.
        const correctionFacilityNames: Ref<Record<string, CorrectionFacilityName>> = ref({})
        // Open corrections per clinic, so a row shows that its clinic has other reports.
        const openCorrectionCounts: Ref<Record<string, number>> = ref({})

        const totalSubmissionsCount: Ref<number> = ref(0)
        // The page lives in the URL (?page=), not in storage. The dashboard restores it from there.
        const currentOffset: Ref<number> = ref(0)
        const itemsPerPage = usePersistentFilters(
            'submissions',
            'pageSize',
            DEFAULT_MODERATION_PAGE_SIZE,
            MODERATION_PAGE_SIZES
        )
        const listOrder: Ref<ListOrder | null> = ref(null)
        // The last list query each dashboard view had, so leaving an edit form returns to the same page.
        const dashboardListQueries: Ref<Record<string, Record<string, string>>> = ref({})
        let submissionListRequest = 0
        let submissionSearchTimer: ReturnType<typeof setTimeout> | undefined
        /** True while the latest list request is in flight, so the table shows skeleton rows instead of "no results". */
        const isListLoading: Ref<boolean> = ref(false)
        /** True from a search keystroke until its request starts. Until then the rows are for the old search. */
        const isListSearchPending: Ref<boolean> = ref(false)
        /** True when the latest list request failed. The table shows an error with Retry. */
        const listError: Ref<boolean> = ref(false)
        // Counts loadSelectedSubmission calls, so a slow answer for an older id is dropped.
        let selectedSubmissionLoads = 0
        const hasNextPage = computed(() => currentOffset.value + itemsPerPage.value < totalSubmissionsCount.value)
        const hasPrevPage = computed(() => currentOffset.value > 0)

        function setDidMutationFail(newValue: boolean) {
            didMutationFail.value = newValue
        }

        /** The submitted clinic on a listing, or the clinic a correction is about. */
        function submissionFacilityName(
            submission: Submission
        ): { nameEn?: string | null, nameJa?: string | null } | undefined {
            if (isCorrection(submission)) {
                const facilityId = submission.correction?.facilityId
                return facilityId === undefined ? undefined : correctionFacilityNames.value[facilityId]
            }
            return submission.facility ?? undefined
        }

        /** Loads the names the list does not have yet. A failure leaves the cell empty, not the list. */
        async function loadCorrectionFacilityNames(submissions: readonly Submission[]) {
            const missing = submissions
                .filter(isCorrection)
                .map(submission => submission.correction?.facilityId)
                .filter((id): id is string => id !== undefined && correctionFacilityNames.value[id] === undefined)
            if (missing.length === 0) {
                return
            }
            try {
                const names = await fetchCorrectionFacilityNames(missing)
                correctionFacilityNames.value = { ...correctionFacilityNames.value, ...names }
            } catch (error) {
                console.error(`Error fetching correction facility names: ${JSON.stringify(error)}`)
            }
        }

        /** Counts for the clinics on this page. A failure leaves the counts out, not the list. */
        async function loadOpenCorrectionCounts(submissions: readonly Submission[]) {
            const facilityIds = submissions
                .filter(isCorrection)
                .map(submission => submission.correction?.facilityId)
                .filter((id): id is string => id !== undefined)
            if (facilityIds.length === 0) {
                return
            }
            try {
                const counts = await fetchOpenCorrectionCounts(facilityIds)
                const refreshed = Object.fromEntries(facilityIds.map(id => [id, counts[id] ?? 0]))
                openCorrectionCounts.value = { ...openCorrectionCounts.value, ...refreshed }
            } catch (error) {
                console.error(`Error fetching open correction counts: ${JSON.stringify(error)}`)
            }
        }

        /** Open corrections on this clinic, the shown one included. Zero while unknown. */
        function openCorrectionCount(facilityId: string | undefined): number {
            return facilityId === undefined ? 0 : openCorrectionCounts.value[facilityId] ?? 0
        }

        function applySubmissionPage(offset: number, rows: Submission[], totalCount: number) {
            currentOffset.value = offset
            submissionsData.value = rows
            totalSubmissionsCount.value = totalCount
        }

        async function getSubmissions() {
            // A tab switch can start a second request before the first returns. Only the latest one lands.
            const request = ++submissionListRequest
            isListLoading.value = true
            listError.value = false
            const query = submissionSearchQuery.value.trim()
            try {
                const orderBy = orderByInput(listOrder.value)
                const page = await loadPageInRange(
                    currentOffset.value,
                    itemsPerPage.value,
                    async offset => {
                        const filters: SubmissionSearchFilters = {
                            offset,
                            limit: itemsPerPage.value,
                            queues: selectedSubmissionQueues.value.length > 0
                                ? selectedSubmissionQueues.value
                                : [...DEFAULT_SUBMISSION_QUEUES],
                            ...(query === '' ? {} : { query }),
                            ...(orderBy === null ? {} : { orderBy })
                        }
                        const { filteredSearchResults, totalCount } = await fetchSubmissionsWithCount(filters)
                        return { rows: filteredSearchResults, totalCount }
                    }
                )
                await Promise.all([loadCorrectionFacilityNames(page.rows), loadOpenCorrectionCounts(page.rows)])
                if (request !== submissionListRequest) {
                    return
                }
                applySubmissionPage(page.offset, page.rows, page.totalCount)
            } catch (error) {
                if (request !== submissionListRequest) {
                    return
                }
                console.error(`Error fetching submissions: ${JSON.stringify(error)}`)
                listError.value = true
                submissionsData.value = []
                totalSubmissionsCount.value = 0
            } finally {
                if (request === submissionListRequest) {
                    isListLoading.value = false
                }
            }
        }

        async function fetchStatusCounts() {
            try {
                const countResults = await Promise.all(SUBMISSION_QUEUES.map(queue =>
                    fetchSubmissionsWithCount({ queues: [queue], limit: 1, offset: 0 })))

                const counts = emptyQueueCounts()
                SUBMISSION_QUEUES.forEach((queue, index) => {
                    counts[queue] = countResults[index]?.totalCount ?? 0
                })
                statusTotalCounts.value = counts
            } catch (error) {
                console.error(`Error fetching submission status counts: ${JSON.stringify(error)}`)
            }
        }

        function setOffset(newOffset: number) {
            currentOffset.value = newOffset
            getSubmissions()
        }

        function setSelectedModerationListViewChosen(selectedOption: SelectedModerationListView) {
            selectedModerationListViewChosen.value = selectedOption
        }

        /** Shows these queues, or the default (New) for []. Starts again from the first page. */
        async function setSelectedSubmissionQueues(queues: SubmissionQueue[]) {
            selectedSubmissionQueues.value = queues
            currentOffset.value = 0
            await getSubmissions()
        }

        function filterSelectedSubmission(submissionId: string | undefined) {
            const fromList = submissionsData.value.find(submission => submission.id === submissionId)
            // A submission loaded by id is kept when the current tab's page does not hold it.
            if (fromList !== undefined || selectedSubmissionData.value?.id !== submissionId) {
                selectedSubmissionData.value = fromList
            }
        }

        /**
         * The submission an edit or review screen opens. A link or a reload can open one that is
         * not on the current tab's page, so it is read by id when the list does not have it.
         */
        async function loadSelectedSubmission(submissionId: string): Promise<Submission | undefined> {
            // Only the latest load may set the screen. Approve and Decline act on selectedSubmissionId,
            // so an older answer that lands last must not show a different submission.
            const load = ++selectedSubmissionLoads
            const fromList = submissionsData.value.find(submission => submission.id === submissionId)
            if (fromList !== undefined) {
                selectedSubmissionData.value = fromList
                return fromList
            }
            // Never leave another submission on screen while this one loads.
            if (selectedSubmissionData.value?.id !== submissionId) {
                selectedSubmissionData.value = undefined
            }
            let loaded: Submission | undefined
            try {
                loaded = await fetchSubmissionById(submissionId) ?? undefined
            } catch (error) {
                console.error(`Error fetching submission: ${JSON.stringify(error)}`)
            }
            if (load !== selectedSubmissionLoads || selectedSubmissionId.value !== submissionId) {
                return undefined
            }
            // eslint-disable-next-line require-atomic-updates -- the load counter above drops a stale answer
            selectedSubmissionData.value = loaded
            return loaded
        }

        /** Searches on the server from the first page, once typing pauses. */
        function setSubmissionSearchQuery(newQuery: string) {
            submissionSearchQuery.value = newQuery
            currentOffset.value = 0
            if (submissionSearchTimer !== undefined) {
                clearTimeout(submissionSearchTimer)
            }
            isListSearchPending.value = true
            submissionSearchTimer = setTimeout(() => {
                submissionSearchTimer = undefined
                isListSearchPending.value = false
                getSubmissions()
            }, SEARCH_DEBOUNCE_MS)
        }

        function rememberDashboardListQuery(view: string, query: Record<string, string>) {
            dashboardListQueries.value = { ...dashboardListQueries.value, [view]: query }
        }

        /** Takes the list state from the URL without loading. A pending search is dropped. */
        function restoreListState(state: ModerationListState) {
            if (submissionSearchTimer !== undefined) {
                clearTimeout(submissionSearchTimer)
                submissionSearchTimer = undefined
            }
            isListSearchPending.value = false
            itemsPerPage.value = state.pageSize
            currentOffset.value = state.offset
            submissionSearchQuery.value = state.search
            listOrder.value = state.order
            selectedSubmissionQueues.value = state.queues === undefined
                ? [...DEFAULT_SUBMISSION_QUEUES]
                : [...state.queues]
        }

        async function updateSubmission(
  updateSubmissionInput: MutationUpdateSubmissionArgs
        ): Promise<ServerResponse<Mutation>> {
            const serverResponse = await graphQLClientRequestWithRetry<Mutation>(
                gqlClient.request.bind(gqlClient),
                updateFacilitySubmissionGqlMutation,
                updateSubmissionInput,
                { abortAfterMs: 15000 }
            )

            if (hasServerErrors(serverResponse)) {
                setDidMutationFail(true)
                return serverResponse
            }

            const updatedSubmission = serverResponse.data?.updateSubmission
            if (!updatedSubmission) {
                setDidMutationFail(true)
                return serverResponse
            }

            const indexOfOutdatedSubmissionData = submissionsData.value
                .findIndex(submission => submission.id === updatedSubmission.id)

            if (indexOfOutdatedSubmissionData === -1) {
                submissionsData.value.push(updatedSubmission)
            } else {
                submissionsData.value[indexOfOutdatedSubmissionData] = updatedSubmission
            }

            selectedSubmissionData.value = updatedSubmission
            await fetchStatusCounts()
            await getSubmissions()

            return serverResponse
        }

        async function approveSubmission() {
            if (!selectedSubmissionId.value) {
                console.error(useTranslation('moderationSubmissionErrors.unableToApprove'))
                return
            }

            const approveSubmissionInput: MutationUpdateSubmissionArgs = {
                id: selectedSubmissionId.value,
                input: {
                    isApproved: true
                }
            }
            return updateSubmission(approveSubmissionInput)
        }

        async function rejectSubmission() {
            if (!selectedSubmissionId.value) {
                console.error(useTranslation('moderationSubmissionErrors.unableToReject'))
                return
            }

            const facilityInputVariables = {
                id: selectedSubmissionId.value,
                input: {
                    isRejected: true,
                    isUnderReview: false
                }
            }

            return updateSubmission(facilityInputVariables)
        }

        function setItemsPerPage(newLimit: number) {
            itemsPerPage.value = newLimit
        }

        function setListOrder(field: string) {
            listOrder.value = nextListOrder(listOrder.value, field)
            currentOffset.value = 0
            return getSubmissions()
        }

        /** Declines one submission from the list. A failure carries the server's first error code. */
        async function rejectSubmissionById(id: string): Promise<BulkRowOutcome> {
            const serverResponse = await graphQLClientRequestWithRetry<Mutation>(
                gqlClient.request.bind(gqlClient),
                updateFacilitySubmissionGqlMutation,
                { id, input: { isRejected: true, isUnderReview: false } },
                { abortAfterMs: 15000 }
            )
            const updatedSubmission = serverResponse.data?.updateSubmission
            if (hasServerErrors(serverResponse) || updatedSubmission === undefined || updatedSubmission === null) {
                return { succeeded: false, errorCode: serverResponse.errors?.[0]?.code }
            }
            return { succeeded: true }
        }

        return {
            getSubmissions,
            isListLoading,
            isListSearchPending,
            listError,
            restoreListState,
            dashboardListQueries,
            rememberDashboardListQuery,
            fetchStatusCounts,
            submissionsData,
            filteredSubmissionDataForListComponent,
            submissionSearchQuery,
            setSubmissionSearchQuery,
            selectedSubmissionId,
            filterSelectedSubmission,
            loadSelectedSubmission,
            selectedSubmissionData,
            correctionFacilityNames,
            submissionFacilityName,
            openCorrectionCount,
            didMutationFail,
            setDidMutationFail,
            selectedModerationListViewChosen,
            setSelectedModerationListViewChosen,
            selectedSubmissionQueues,
            setSelectedSubmissionQueues,
            statusTotalCounts,
            updateSubmission,
            approveSubmission,
            rejectSubmission,
            totalSubmissionsCount,
            currentOffset,
            itemsPerPage,
            listOrder,
            setListOrder,
            rejectSubmissionById,
            setOffset,
            hasNextPage,
            hasPrevPage,
            setItemsPerPage
        }
    }
)

const updateFacilitySubmissionGqlMutation = gql`
mutation Mutation($id: ID!, $input: UpdateSubmissionInput!) {
  updateSubmission(id: $id, input: $input) {
    ${submissionSelection}
  }
}`
