import type { Event } from '@sentry/node'

/** Span attributes that hold a request URL or its query string. */
const URL_ATTRIBUTES = ['url.full', 'http.url', 'http.target'] as const
const QUERY_ATTRIBUTES = ['url.query', 'http.query'] as const

/** Returns the URL without its query string and fragment. */
export function withoutUrlQuery(url: string): string {
    const end = url.search(/[?#]/)
    return end === -1 ? url : url.slice(0, end)
}

function withoutQueryAttributes(data: Record<string, unknown> | undefined): void {
    if (data === undefined) {
        return
    }
    for (const key of URL_ATTRIBUTES) {
        const value = data[key]
        if (typeof value === 'string') {
            data[key] = withoutUrlQuery(value)
        }
    }
    for (const key of QUERY_ATTRIBUTES) {
        delete data[key]
    }
}

/**
 * Drops the request body, query string, cookies, and the URL's query from an event before it leaves.
 * A GraphQL GET carries the query document and its variables in the URL, and the SDK keeps every
 * query parameter that does not look like a secret. Transactions repeat the URL in span attributes.
 */
export function withoutRequestData<T extends Event>(event: T): T {
    if (event.request !== undefined) {
        delete event.request.data
        delete event.request.query_string
        delete event.request.cookies
        if (typeof event.request.url === 'string') {
            event.request.url = withoutUrlQuery(event.request.url)
        }
    }
    withoutQueryAttributes(event.contexts?.trace?.data)
    for (const span of event.spans ?? []) {
        withoutQueryAttributes(span.data)
    }
    return event
}
