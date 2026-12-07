import type { LocationQuery } from 'vue-router'
import { SubmissionQueue } from '@findadoc/graphql'
import { DEFAULT_MODERATION_PAGE_SIZE, MODERATION_PAGE_SIZES, type ListOrder } from './moderationTable'

/**
 * What a moderation list keeps in the URL, so a reload, the back button, or a shared link opens
 * the same page of the same list.
 */
export interface ModerationListState {
    offset: number
    pageSize: number
    search: string
    order: ListOrder | null
    /** The submission queues. Other lists leave it out. */
    queues?: SubmissionQueue[]
}

/** The query keys a list owns. `view` belongs to the dashboard and is kept as it is. */
export const MODERATION_LIST_QUERY_KEYS = ['page', 'size', 'q', 'sort', 'queues'] as const

/** The API refuses a longer list query (LIST_QUERY_MAX). */
export const MODERATION_SEARCH_MAX = 128

/** The page number cap keeps a typed URL from asking for an absurd offset. */
const MAX_PAGE = 100_000

const SORT_FIELD = /^[A-Za-z]{1,40}$/

const QUEUE_VALUES = new Set<string>(Object.values(SubmissionQueue))

function isSubmissionQueue(value: string): value is SubmissionQueue {
    return QUEUE_VALUES.has(value)
}

function firstValue(value: LocationQuery[string] | undefined): string | undefined {
    const first = Array.isArray(value) ? value[0] : value
    return typeof first === 'string' ? first : undefined
}

/** A 1-based page number, or 1 for anything else. */
export function parsePage(raw: string | undefined): number {
    if (raw === undefined || !/^\d{1,6}$/.test(raw)) {
        return 1
    }
    const page = Number(raw)
    return page >= 1 && page <= MAX_PAGE ? page : 1
}

/** One of the offered page sizes, or null. */
export function parsePageSize(raw: string | undefined): number | null {
    if (raw === undefined) {
        return null
    }
    const size = Number(raw)
    return (MODERATION_PAGE_SIZES as readonly number[]).includes(size) ? size : null
}

/** `field` sorts ascending and `-field` descending. The API ignores a field it does not sort on. */
export function parseSort(raw: string | undefined): ListOrder | null {
    if (raw === undefined) {
        return null
    }
    const descending = raw.startsWith('-')
    const field = descending ? raw.slice(1) : raw
    if (!SORT_FIELD.test(field)) {
        return null
    }
    return { field, direction: descending ? 'desc' : 'asc' }
}

/** The URL value for a choice of no queue, so a reload keeps every chip off. */
export const NO_QUEUES_QUERY_VALUE = 'none'

/** The queues named in the URL, each once, [] for `none`, or null when none is valid. */
export function parseQueues(raw: string | undefined): SubmissionQueue[] | null {
    if (raw === undefined) {
        return null
    }
    if (raw === NO_QUEUES_QUERY_VALUE) {
        return []
    }
    const queues = [...new Set(raw.split(',').map(part => part.trim()).filter(isSubmissionQueue))]
    return queues.length > 0 ? queues : null
}

export function sortQueryValue(order: ListOrder): string {
    return order.direction === 'desc' ? `-${order.field}` : order.field
}

/**
 * Reads a list's state from the URL. A missing size uses the size this list remembers, and
 * anything invalid falls back to the first page, no search, and the default order.
 */
export function readModerationListQuery(query: LocationQuery, rememberedPageSize: number): ModerationListState {
    const pageSize = parsePageSize(firstValue(query.size)) ?? rememberedPageSize
    const page = parsePage(firstValue(query.page))
    const queues = parseQueues(firstValue(query.queues))
    return {
        offset: (page - 1) * pageSize,
        pageSize,
        search: (firstValue(query.q) ?? '').slice(0, MODERATION_SEARCH_MAX),
        order: parseSort(firstValue(query.sort)),
        ...(queues === null ? {} : { queues })
    }
}

function sameQueues(left: readonly SubmissionQueue[], right: readonly SubmissionQueue[]): boolean {
    return left.length === right.length && left.every(queue => right.includes(queue))
}

/**
 * The URL query for a list's state. Defaults are left out, so the first page of a fresh list
 * has a short URL. The size is written on every later page, so a shared page number means the
 * same rows for someone who remembers another size.
 */
export function moderationListQuery(
    state: ModerationListState,
    defaultQueues: readonly SubmissionQueue[] = []
): Record<string, string> {
    const query: Record<string, string> = {}
    const page = state.pageSize > 0 ? Math.floor(state.offset / state.pageSize) + 1 : 1
    if (page > 1) {
        query.page = String(page)
    }
    if (page > 1 || state.pageSize !== DEFAULT_MODERATION_PAGE_SIZE) {
        query.size = String(state.pageSize)
    }
    const search = state.search.trim()
    if (search !== '') {
        query.q = search
    }
    if (state.order !== null) {
        query.sort = sortQueryValue(state.order)
    }
    if (state.queues !== undefined && !sameQueues(state.queues, defaultQueues)) {
        query.queues = state.queues.length > 0 ? state.queues.join(',') : NO_QUEUES_QUERY_VALUE
    }
    return query
}

/** The current URL query with the list's keys replaced. Other keys, such as `view`, stay. */
export function withModerationListQuery(
    current: LocationQuery,
    listQuery: Record<string, string>
): LocationQuery {
    const next: LocationQuery = {}
    for (const [key, value] of Object.entries(current)) {
        if (!(MODERATION_LIST_QUERY_KEYS as readonly string[]).includes(key)) {
            next[key] = value
        }
    }
    return { ...next, ...listQuery }
}

/** True when the URL already holds this list state, so nothing needs to change. */
export function moderationListQueryMatches(current: LocationQuery, listQuery: Record<string, string>): boolean {
    return MODERATION_LIST_QUERY_KEYS.every(key => firstValue(current[key]) === listQuery[key])
}
