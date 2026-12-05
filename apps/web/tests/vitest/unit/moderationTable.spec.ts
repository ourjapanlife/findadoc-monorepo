import { describe, expect, it } from 'vitest'
import { OrderDirection } from '@findadoc/graphql'
import {
    bulkSelectableRows,
    columnOrder,
    loadPageInRange,
    nextListOrder,
    orderByInput,
    pageOffsetInRange,
    pageSelectionState,
    paginationIsCompact,
    paginationItems,
    reorderColumns,
    runBulkSubmissionAction,
    isBulkRejectable
} from '~/utils/moderationTable'

describe('moderation table', () => {
    it('flips the same column and starts a new column ascending', () => {
        expect(nextListOrder(null, 'createdDate')).toEqual({ field: 'createdDate', direction: 'asc' })
        expect(nextListOrder({ field: 'createdDate', direction: 'asc' }, 'createdDate')).toEqual({
            field: 'createdDate',
            direction: 'desc'
        })
        expect(nextListOrder({ field: 'createdDate', direction: 'desc' }, 'nameEn')).toEqual({
            field: 'nameEn',
            direction: 'asc'
        })
    })

    it('sends the sort to the server as orderBy', () => {
        expect(orderByInput(null)).toBeNull()
        expect(orderByInput({ field: 'nameEn', direction: 'desc' })).toEqual([{
            fieldToOrder: 'nameEn',
            orderDirection: OrderDirection.Desc
        }])
    })

    it('hides page numbers when the row is tight and keeps a window otherwise', () => {
        expect(paginationIsCompact(639)).toBe(true)
        expect(paginationIsCompact(640)).toBe(false)
        expect(paginationItems(3, 2)).toEqual([1, 2, 3])
        expect(paginationItems(10, 5)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10])
    })

    it('knows when every row on the page is selected', () => {
        expect(pageSelectionState(['a', 'b'], new Set(['a']))).toBe('some')
        expect(pageSelectionState(['a', 'b'], new Set(['a', 'b', 'c']))).toBe('all')
        expect(pageSelectionState([], new Set(['a']))).toBe('none')
    })

    it('reorders columns and keeps unknown saved ids out', () => {
        expect(reorderColumns(['name', 'status', 'created'], 'created', 'name')).toEqual([
            'created',
            'name',
            'status'
        ])
        expect(columnOrder(['created', 'missing', 'name'], ['name', 'status', 'created'])).toEqual([
            'created',
            'name',
            'status'
        ])
    })

    it('reports every row when one action fails', async () => {
        const results = await runBulkSubmissionAction(
            [
                { id: '1', label: 'A' },
                { id: '2', label: 'B' },
                { id: '3', label: 'C' }
            ],
            async id => {
                if (id === '2') {
                    throw new Error('no')
                }
                return id === '3' ? { succeeded: false, errorCode: 'SUBMISSION_STATUS_CHANGED' } : { succeeded: true }
            }
        )
        expect(results).toEqual([
            { id: '1', label: 'A', succeeded: true },
            { id: '2', label: 'B', succeeded: false },
            { id: '3', label: 'C', succeeded: false, errorCode: 'SUBMISSION_STATUS_CHANGED' }
        ])
    })

    it('lets only open listings be ticked for bulk reject', () => {
        const open = { isApproved: false, isRejected: false, isCorrection: false }

        expect(isBulkRejectable(open)).toBe(true)
        expect(isBulkRejectable({ ...open, isApproved: true })).toBe(false)
        expect(isBulkRejectable({ ...open, isRejected: true })).toBe(false)
        expect(isBulkRejectable({ ...open, isCorrection: true })).toBe(false)
    })

    it('keeps a stored page that still has rows', () => {
        expect(pageOffsetInRange(25, 25, 60)).toBe(25)
    })

    it('moves a stored page that is past the end back onto the last page', () => {
        expect(pageOffsetInRange(50, 25, 30)).toBe(25)
        expect(pageOffsetInRange(50, 25, 0)).toBe(0)
    })

    it('normalizes a negative stored offset before the first request', async () => {
        const requested: number[] = []
        const page = await loadPageInRange(-10, 25, async offset => {
            requested.push(offset)
            return {
                rows: ['first'],
                totalCount: 30
            }
        })
        expect(requested).toEqual([0])
        expect(page).toEqual({ rows: ['first'], totalCount: 30, offset: 0 })
    })

    it('loads the last page when the stored page is gone', async () => {
        const requested: number[] = []
        const page = await loadPageInRange(50, 25, async offset => {
            requested.push(offset)
            return {
                rows: offset === 25 ? ['last'] : [],
                totalCount: 30
            }
        })
        expect(requested).toEqual([50, 25])
        expect(page).toEqual({ rows: ['last'], totalCount: 30, offset: 25 })
    })
})

describe('bulkSelectableRows', () => {
    it('leaves out a row marked not selectable, such as a correction', () => {
        const rows = [{ id: 'listing' }, { id: 'correction', selectable: false }, { id: 'other', selectable: true }]

        expect(bulkSelectableRows(rows).map(row => row.id)).toEqual(['listing', 'other'])
    })
})
