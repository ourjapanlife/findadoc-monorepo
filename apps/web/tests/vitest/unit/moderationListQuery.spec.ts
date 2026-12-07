import { describe, expect, it } from 'vitest'
import { SubmissionQueue } from '@findadoc/graphql'
import {
    moderationListQuery,
    moderationListQueryMatches,
    parsePage,
    parseQueues,
    parseSort,
    readModerationListQuery,
    withModerationListQuery
} from '~/utils/moderationListQuery'

const NEW_ONLY = [SubmissionQueue.New]

describe('moderation list URL state', () => {
    it('reads the page, size, search, sort, and queues a shared link carries', () => {
        const state = readModerationListQuery(
            { view: 'submissions', page: '3', size: '50', q: 'Taro', sort: '-createdDate', queues: 'NEW,APPROVED' },
            25
        )

        expect(state).toEqual({
            offset: 100,
            pageSize: 50,
            search: 'Taro',
            order: { field: 'createdDate', direction: 'desc' },
            queues: [SubmissionQueue.New, SubmissionQueue.Approved]
        })
    })

    it('uses the remembered page size when the link has none', () => {
        expect(readModerationListQuery({ page: '2' }, 100)).toMatchObject({ offset: 100, pageSize: 100 })
    })

    it('falls back to the first page, no search, and the default order for anything invalid', () => {
        const state = readModerationListQuery({ page: '-2', size: '7', sort: 'name;drop', queues: 'NOPE' }, 25)

        expect(state).toEqual({ offset: 0, pageSize: 25, search: '', order: null })
        expect(parsePage('1e3')).toBe(1)
        expect(parsePage('9999999')).toBe(1)
        expect(parseSort('-')).toBeNull()
        expect(parseQueues('NEW,NEW,FOR_REVIEW')).toEqual([SubmissionQueue.New, SubmissionQueue.ForReview])
    })

    it('cuts a typed search to the length the API accepts', () => {
        expect(readModerationListQuery({ q: 'a'.repeat(300) }, 25).search).toHaveLength(128)
    })

    it('leaves the defaults out, so a fresh list has a short URL', () => {
        expect(moderationListQuery({ offset: 0, pageSize: 25, search: '  ', order: null, queues: NEW_ONLY }, NEW_ONLY))
            .toEqual({})
    })

    it('writes the size on every later page, so a shared page shows the same rows', () => {
        expect(moderationListQuery({ offset: 50, pageSize: 25, search: ' Taro ', order: null }))
            .toEqual({ page: '3', size: '25', q: 'Taro' })
        expect(moderationListQuery({
            offset: 0,
            pageSize: 100,
            search: '',
            order: { field: 'name', direction: 'asc' },
            queues: [SubmissionQueue.Approved, SubmissionQueue.Rejected]
        }, NEW_ONLY)).toEqual({ size: '100', sort: 'name', queues: 'APPROVED,REJECTED' })
    })

    it('reads back what it writes', () => {
        const state = {
            offset: 200,
            pageSize: 100,
            search: 'クリニック',
            order: { field: 'updatedDate', direction: 'desc' as const },
            queues: [SubmissionQueue.UserFeedback]
        }

        expect(readModerationListQuery(moderationListQuery(state, NEW_ONLY), 25)).toEqual(state)
    })

    it('keeps a choice of no queue through a reload', () => {
        const state = { offset: 0, pageSize: 25, search: '', order: null, queues: [] }

        expect(moderationListQuery(state, NEW_ONLY)).toEqual({ queues: 'none' })
        expect(readModerationListQuery(moderationListQuery(state, NEW_ONLY), 25)).toEqual(state)
    })

    it('reads only the exact word for no queue', () => {
        expect(parseQueues('none')).toEqual([])
        expect(parseQueues('')).toBeNull()
        expect(parseQueues('none,NEW')).toEqual([SubmissionQueue.New])
        expect(parseQueues('NONE')).toBeNull()
    })

    it('keeps the view and replaces only the list keys', () => {
        const next = withModerationListQuery({ view: 'facilities', page: '4', q: 'old' }, { sort: 'nameEn' })

        expect(next).toEqual({ view: 'facilities', sort: 'nameEn' })
        expect(moderationListQueryMatches(next, { sort: 'nameEn' })).toBe(true)
        expect(moderationListQueryMatches(next, { sort: 'nameEn', page: '2' })).toBe(false)
    })
})
