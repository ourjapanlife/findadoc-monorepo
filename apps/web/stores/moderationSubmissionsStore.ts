import { gql } from 'graphql-request'
import { defineStore } from 'pinia'
import { ref, type Ref } from 'vue'
import { fetchSubmissionsWithCount } from '../utils/graphqlHelpers'
import { submissionSelection } from '../utils/graphqlSelection'
import { SubmissionQueue } from '@findadoc/graphql'
import type { Submission, MutationUpdateSubmissionArgs, Mutation, SubmissionSearchFilters } from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry } from '~/utils/graphql.js'
import type { ServerResponse } from '~/typedefs/serverResponse'
import { usePersistentFilters } from '~/composables/usePersistentFilters'
import { useTranslation } from '~/composables/useTranslation'
import { hasServerErrors } from '~/utils/moderationUtils'
import { isCorrection } from '~/utils/moderationSubmissionStatus'
import {
    fetchCorrectionFacilityNames,
    fetchOpenCorrectionCounts,
    fetchSubmissionById,
    type CorrectionFacilityName
} from '~/utils/moderationCorrections'
import { toastModerationLoadError } from '~/utils/moderationListToast'
import {
    DEFAULT_MODERATION_PAGE_SIZE,
    loadPageInRange,
    MODERATION_PAGE_SIZES,
    nextListOrder,
    orderByInput,
    type BulkRowOutcome,
    type ListOrder
} from '~/utils/moderationTable'

export enum SelectedModerationListView {
    Facilities = 'FACILITIES',
    HealthcareProfessionals = 'HEALTHCARE_PROFESSIONALS',
    Submissions = 'SUBMISSIONS',
    /** Admins: pick a clinic to set up its account (#192). */
    ClinicAccounts = 'CLINIC_ACCOUNTS'
}

/**
 * The moderation queues, in the order the status chip lists them (#313). The API decides what
 * each holds: New and For review are listings, User feedback is open corrections (#22), and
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
        const filteredSubmissionDataForListComponent: Ref<Submission[]> = ref([])
        const submissionSearchQuery: Ref<string> = ref('')
        const didMutationFail: Ref<boolean> = ref(false)
        // The status chip. Not kept between visits: a filter left on from an earlier visit looked
        // like an empty queue (#313).
        const selectedSubmissionQueues: Ref<SubmissionQueue[]> = ref([...DEFAULT_SUBMISSION_QUEUES])
        const statusTotalCounts: Ref<SubmissionQueueCounts> = ref(emptyQueueCounts())
        // A correction row stores only the facility id. The list shows the clinic's name.
        const correctionFacilityNames: Ref<Record<string, CorrectionFacilityName>> = ref({})
        // Open corrections per clinic, so a row shows that its clinic has other reports.
        const openCorrectionCounts: Ref<Record<string, number>> = ref({})

        const totalSubmissionsCount: Ref<number> = ref(0)
        const currentOffset = usePersistentFilters('submissions', 'offset', 0)
        const itemsPerPage = usePersistentFilters(
            'submissions',
            'pageSize',
            DEFAULT_MODERATION_PAGE_SIZE,
            MODERATION_PAGE_SIZES
        )
        const listOrder: Ref<ListOrder | null> = ref(null)
        let submissionListRequest = 0
        /** True while the latest list request is in flight, so the table shows Chiko instead of "no results". */
        const isListLoading: Ref<boolean> = ref(false)
        // Counts loadSelectedSubmission calls, so a slow answer for an older id is dropped.
        let selectedSubmissionLoads = 0
        const hasNextPage = computed(() => currentOffset.value + itemsPerPage.value < totalSubmissionsCount.value)
        const hasPrevPage = computed(() => currentOffset.value > 0)

        function setDidMutationFail(newValue: boolean) {
            didMutationFail.value = newValue
        }

        function applySearchFilter(submissions: Submission[]) {
            const query = submissionSearchQuery.value.trim().toLowerCase()
            if (!query) {
                return submissions
            }
            return submissions.filter((submission: Submission) => {
                const submissionId = submission.id.toLowerCase()
                const healthcareProfessionalName = submission.healthcareProfessionalName.toLowerCase()
                const facility = submissionFacilityName(submission)
                const facilityNameEn = facility?.nameEn?.toLowerCase() || ''
                const facilityNameJa = facility?.nameJa?.toLowerCase() || ''
                return submissionId.includes(query)
                  || healthcareProfessionalName.includes(query)
                  || facilityNameEn.includes(query)
                  || facilityNameJa.includes(query)
            })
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
            filteredSubmissionDataForListComponent.value = applySearchFilter(rows)
        }

        async function getSubmissions() {
            // A tab switch can start a second request before the first returns. Only the latest one lands.
            const request = ++submissionListRequest
            isListLoading.value = true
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
                            ...(orderBy === null ? {} : { orderBy })
                        }
                        const { filteredSearchResults, totalCount } = await fetchSubmissionsWithCount(filters)
                        return { rows: filteredSearchResults, totalCount }
                    }
                )
                // Names first: the search box matches a correction by its clinic's name.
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
                toastModerationLoadError('moderationListErrors.submissions')
                submissionsData.value = []
                filteredSubmissionDataForListComponent.value = []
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

        function setSubmissionSearchQuery(newQuery: string) {
            submissionSearchQuery.value = newQuery
            filteredSubmissionDataForListComponent.value = applySearchFilter(submissionsData.value)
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
