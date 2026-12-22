import { setActivePinia, createPinia } from 'pinia'
import { expect } from 'chai'
import { vi, beforeEach, describe, it } from 'vitest'
import {
    FacilityCorrectionReason,
    SubmissionKind,
    SubmissionQueue,
    type Submission,
    type SubmissionSearchFilters
} from '@findadoc/graphql'

const graphQLClientRequestWithRetry = vi.fn()

vi.mock('@findadoc/web-base/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: (...args: unknown[]) => graphQLClientRequestWithRetry(...args)
}))

vi.mock('@findadoc/web-base/utils/graphql', () => ({
    gqlClient: { request: vi.fn() },
    graphQLClientRequestWithRetry: (...args: unknown[]) => graphQLClientRequestWithRetry(...args)
}))

const { useModerationSubmissionsStore } = await import('~/stores/moderationSubmissionsStore')

// Fake rows only.
const FACILITY_ID = '6f1c2a5e-4b3d-4c2a-9e1f-0a1b2c3d4e5f'

function submission(id: string, kind: SubmissionKind, status: Partial<Submission> = {}): Submission {
    return {
        id,
        kind,
        googleMapsUrl: '',
        healthcareProfessionalName: kind === SubmissionKind.Listing ? 'Taro Example' : '',
        spokenLanguages: [],
        isUnderReview: false,
        isApproved: false,
        isRejected: false,
        createdDate: '2026-11-01T00:00:00.000Z',
        updatedDate: '2026-11-01T00:00:00.000Z',
        correction: kind === SubmissionKind.Correction
            ? {
                facilityId: FACILITY_ID,
                reasons: [FacilityCorrectionReason.WrongLanguages],
                changes: {}
            }
            : null,
        ...status
    }
}

const ROWS: Submission[] = [
    submission('listing-new', SubmissionKind.Listing),
    submission('correction-new', SubmissionKind.Correction),
    submission('correction-review', SubmissionKind.Correction, { isUnderReview: true }),
    submission('correction-approved', SubmissionKind.Correction, { isApproved: true })
]

type SubmissionsVariables = { listFilters: SubmissionSearchFilters }

const requestedFilters: SubmissionSearchFilters[] = []

const isOpen = (row: Submission) => !row.isApproved && !row.isRejected
const isListing = (row: Submission) => row.kind === SubmissionKind.Listing

/** What each queue holds, as submissionService decides it. */
const QUEUE_HOLDS: Record<SubmissionQueue, (row: Submission) => boolean> = {
    [SubmissionQueue.New]: row => isListing(row) && isOpen(row) && !row.isUnderReview,
    [SubmissionQueue.ForReview]: row => isListing(row) && row.isUnderReview,
    [SubmissionQueue.Approved]: row => row.isApproved,
    [SubmissionQueue.Rejected]: row => row.isRejected,
    [SubmissionQueue.UserFeedback]: row => !isListing(row) && isOpen(row)
}

/** A tiny stand-in for the API: it filters by kind and status like submissionService does. */
function answer(variables: Record<string, unknown>) {
    if ('listFilters' in variables) {
        const { listFilters } = variables as SubmissionsVariables
        requestedFilters.push(listFilters)
        const rows = ROWS.filter(row => (listFilters.kind === undefined || listFilters.kind === row.kind)
          && (!listFilters.isPending || (isOpen(row) && !row.isUnderReview))
          && (!listFilters.isOpen || isOpen(row))
          && (!listFilters.isUnderReview || row.isUnderReview)
          && (!listFilters.isApproved || row.isApproved)
          && (!listFilters.isRejected || row.isRejected)
          && (!listFilters.queues?.length || listFilters.queues.some(queue => QUEUE_HOLDS[queue](row))))
        return { data: { submissions: rows, submissionsTotalCount: rows.length }, errors: [], hasErrors: false }
    }
    if ('facilityIds' in variables) {
        const count = ROWS.filter(row => row.kind === SubmissionKind.Correction && isOpen(row)).length
        return { data: { openCorrectionCounts: [{ facilityId: FACILITY_ID, count }] }, errors: [], hasErrors: false }
    }
    // The aliased facility-name query: one alias per id variable.
    const names = Object.fromEntries(Object.values(variables).map((id, index) => [
        `f${index}`,
        { id, nameEn: 'Example Minato Clinic', nameJa: '港サンプルクリニック' }
    ]))
    return { data: names, errors: [], hasErrors: false }
}

describe('moderationSubmissionsStore queues (#22)', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        requestedFilters.length = 0
        graphQLClientRequestWithRetry.mockReset()
        graphQLClientRequestWithRetry.mockImplementation(
            (_request: unknown, _query: unknown, variables: Record<string, unknown>) => Promise.resolve(answer(variables))
        )
    })

    it('lists new and under-review corrections in User feedback, with the clinic name', async () => {
        const store = useModerationSubmissionsStore()
        await store.setSelectedSubmissionQueues([SubmissionQueue.UserFeedback])

        expect(store.filteredSubmissionDataForListComponent.map(row => row.id))
            .to.have.members(['correction-new', 'correction-review'])
        // The server filters and pages the queue: one page, never a 1000-row download.
        expect(requestedFilters.at(-1)).to.deep.include({
            queues: [SubmissionQueue.UserFeedback],
            limit: store.itemsPerPage,
            offset: 0
        })
        const first = store.filteredSubmissionDataForListComponent[0]
        expect(first && store.submissionFacilityName(first)?.nameEn).to.equal('Example Minato Clinic')
    })

    it('keeps corrections out of New', async () => {
        const store = useModerationSubmissionsStore()
        await store.setSelectedSubmissionQueues([SubmissionQueue.New])

        expect(store.filteredSubmissionDataForListComponent.map(row => row.id)).to.deep.equal(['listing-new'])
        expect(requestedFilters.at(-1)?.queues).to.deep.equal([SubmissionQueue.New])
    })

    it('shows decided corrections in Approved next to listings', async () => {
        const store = useModerationSubmissionsStore()
        await store.setSelectedSubmissionQueues([SubmissionQueue.Approved])

        expect(store.filteredSubmissionDataForListComponent.map(row => row.id)).to.deep.equal(['correction-approved'])
    })

    it('searches on the server from the first page once typing pauses', async () => {
        vi.useFakeTimers()
        try {
            const store = useModerationSubmissionsStore()
            await store.setSelectedSubmissionQueues([SubmissionQueue.UserFeedback])
            store.currentOffset = 25
            const requestsBefore = requestedFilters.length

            store.setSubmissionSearchQuery('港サン')
            store.setSubmissionSearchQuery(' 港サンプル ')
            expect(store.currentOffset).to.equal(0)
            expect(requestedFilters.length).to.equal(requestsBefore)
            // The old rows are for the old text, so the table must not call them "no results" yet.
            expect(store.isListSearchPending).to.equal(true)

            await vi.runAllTimersAsync()

            // One request for the last text, trimmed, with the queue and the first page.
            expect(requestedFilters.length).to.equal(requestsBefore + 1)
            expect(requestedFilters.at(-1)).to.deep.include({
                query: '港サンプル',
                queues: [SubmissionQueue.UserFeedback],
                offset: 0
            })
            expect(store.isListSearchPending).to.equal(false)
        } finally {
            vi.useRealTimers()
        }
    })

    it('drops a pending search when the list state is restored', () => {
        vi.useFakeTimers()
        try {
            const store = useModerationSubmissionsStore()
            store.setSubmissionSearchQuery('港サン')
            expect(store.isListSearchPending).to.equal(true)

            store.restoreListState({ offset: 0, pageSize: 25, search: '', order: null })
            expect(store.isListSearchPending).to.equal(false)
        } finally {
            vi.useRealTimers()
        }
    })

    it('shows an error instead of an empty queue when the list fails to load', async () => {
        graphQLClientRequestWithRetry.mockImplementation(() => Promise.resolve({
            data: {},
            errors: [{ code: 'NETWORK' }],
            hasErrors: true
        }))
        const store = useModerationSubmissionsStore()
        await store.getSubmissions()

        expect(store.listError).to.equal(true)
        expect(store.submissionsData).to.deep.equal([])
    })

    it('takes the page, search, sort, and queues from the URL without loading', () => {
        const store = useModerationSubmissionsStore()
        store.restoreListState({
            offset: 50,
            pageSize: 25,
            search: 'Taro',
            order: { field: 'createdDate', direction: 'desc' },
            queues: [SubmissionQueue.Approved]
        })

        expect(store.currentOffset).to.equal(50)
        expect(store.submissionSearchQuery).to.equal('Taro')
        expect(store.listOrder).to.deep.equal({ field: 'createdDate', direction: 'desc' })
        expect(store.selectedSubmissionQueues).to.deep.equal([SubmissionQueue.Approved])
        expect(graphQLClientRequestWithRetry.mock.calls).to.have.length(0)
    })

    it('knows how many open reports the clinic of each row has', async () => {
        const store = useModerationSubmissionsStore()
        await store.setSelectedSubmissionQueues([SubmissionQueue.UserFeedback])

        expect(store.openCorrectionCount(FACILITY_ID)).to.equal(2)
        expect(store.openCorrectionCount(undefined)).to.equal(0)
    })

    it('counts open corrections for the User feedback tab', async () => {
        const store = useModerationSubmissionsStore()
        await store.fetchStatusCounts()

        expect(store.statusTotalCounts[SubmissionQueue.UserFeedback]).to.equal(2)
        expect(store.statusTotalCounts[SubmissionQueue.New]).to.equal(1)
    })

    it('starts on the work waiting for a moderator: New and User feedback', async () => {
        const store = useModerationSubmissionsStore()
        await store.getSubmissions()

        const waiting = [SubmissionQueue.New, SubmissionQueue.UserFeedback]
        expect(store.selectedSubmissionQueues).to.deep.equal(waiting)
        expect(requestedFilters.at(-1)?.queues).to.deep.equal(waiting)
        expect(store.filteredSubmissionDataForListComponent.map(row => row.id))
            .to.have.members(['listing-new', 'correction-new', 'correction-review'])
    })

    it('shows several chosen queues together', async () => {
        const store = useModerationSubmissionsStore()
        await store.setSelectedSubmissionQueues([SubmissionQueue.New, SubmissionQueue.Approved])

        expect(store.filteredSubmissionDataForListComponent.map(row => row.id))
            .to.have.members(['listing-new', 'correction-approved'])
    })
})

describe('moderationSubmissionsStore selected submission', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        graphQLClientRequestWithRetry.mockReset()
    })

    it('keeps the latest submission when an older load answers last', async () => {
        const answers = new Map<string, (value: unknown) => void>()
        graphQLClientRequestWithRetry.mockImplementation(
            (_request: unknown, _query: unknown, variables: { id: string }) => new Promise(resolve => {
                answers.set(variables.id, resolve)
            })
        )
        const store = useModerationSubmissionsStore()
        const answerLoad = (id: string) => answers.get(id)?.({
            data: { submission: submission(id, SubmissionKind.Correction) },
            errors: [],
            hasErrors: false
        })

        store.selectedSubmissionId = 'first-report'
        const first = store.loadSelectedSubmission('first-report')
        store.selectedSubmissionId = 'second-report'
        const second = store.loadSelectedSubmission('second-report')

        answerLoad('second-report')
        await second
        answerLoad('first-report')
        await first

        // Approve acts on selectedSubmissionId, so the screen must show that same submission.
        expect(store.selectedSubmissionData?.id).to.equal('second-report')
        expect(await first).to.equal(undefined)
    })
})
