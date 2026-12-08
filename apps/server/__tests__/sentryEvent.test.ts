import { describe, expect, it } from 'vitest'
import type { Event } from '@sentry/node'
import { withoutRequestData, withoutUrlQuery } from '../src/sentryEvent.js'

const QUERY = 'query=%7Bfacility(id%3A%22fake-id%22)%7Bid%7D%7D&variables=%7B%22email%22%3A%22test%40example.com%22%7D'
const BASE_URL = 'https://api.example.test/'

function errorEvent(url: string | undefined): Event {
    return {
        type: undefined,
        request: {
            url,
            method: 'GET',
            query_string: QUERY,
            data: '{"variables":{"email":"test@example.com"}}',
            cookies: { session: 'fake-cookie' },
            headers: { 'user-agent': 'vitest' }
        }
    }
}

function transactionEvent(url: string): Event {
    const urlData = {
        'url.full': url,
        'http.url': url,
        'http.target': url.slice(BASE_URL.length - 1),
        'url.query': `?${QUERY}`,
        'http.method': 'GET'
    }
    return {
        type: 'transaction',
        request: { url, method: 'GET', query_string: QUERY },
        contexts: { trace: { trace_id: 'fake-trace', span_id: 'fake-span', data: { ...urlData } } },
        spans: [
            { span_id: 'fake-child', trace_id: 'fake-trace', start_timestamp: 0, data: { ...urlData } },
            { span_id: 'fake-other', trace_id: 'fake-trace', start_timestamp: 0, data: { 'db.system': 'postgresql' } }
        ]
    }
}

describe('withoutUrlQuery', () => {
    it('drops the query string and the fragment', () => {
        expect(withoutUrlQuery(`${BASE_URL}?${QUERY}#part`)).toBe(BASE_URL)
        expect(withoutUrlQuery(`${BASE_URL}#part`)).toBe(BASE_URL)
    })

    it('leaves a URL with no query unchanged', () => {
        expect(withoutUrlQuery(`${BASE_URL}health`)).toBe(`${BASE_URL}health`)
    })
})

describe('withoutRequestData', () => {
    it('removes the query from an error event URL along with the body, query string, and cookies', () => {
        const { request } = withoutRequestData(errorEvent(`${BASE_URL}?${QUERY}`))

        expect(request?.url).toBe(BASE_URL)
        expect(request?.data).toBeUndefined()
        expect(request?.query_string).toBeUndefined()
        expect(request?.cookies).toBeUndefined()
        expect(request?.method).toBe('GET')
        expect(JSON.stringify(request)).not.toContain('example.com')
    })

    it('keeps an error event URL that has no query', () => {
        expect(withoutRequestData(errorEvent(`${BASE_URL}health`)).request?.url).toBe(`${BASE_URL}health`)
    })

    it('accepts an error event without a request or URL', () => {
        expect(withoutRequestData({ type: undefined, message: 'fake' })).toEqual({ type: undefined, message: 'fake' })
        expect(withoutRequestData(errorEvent(undefined)).request?.url).toBeUndefined()
    })

    it('removes the query from a transaction URL and its span attributes', () => {
        const event = withoutRequestData(transactionEvent(`${BASE_URL}?${QUERY}`))

        expect(event.request?.url).toBe(BASE_URL)
        expect(event.request?.query_string).toBeUndefined()
        for (const data of [event.contexts?.trace?.data, event.spans?.[0]?.data]) {
            expect(data).toEqual({
                'url.full': BASE_URL,
                'http.url': BASE_URL,
                'http.target': '/',
                'http.method': 'GET'
            })
        }
        expect(event.spans?.[1]?.data).toEqual({ 'db.system': 'postgresql' })
        expect(JSON.stringify(event)).not.toContain('fake-id')
        expect(JSON.stringify(event)).not.toContain('example.com')
    })

    it('keeps transaction URLs that have no query', () => {
        const event = withoutRequestData(transactionEvent(`${BASE_URL}health`))

        expect(event.request?.url).toBe(`${BASE_URL}health`)
        expect(event.contexts?.trace?.data?.['url.full']).toBe(`${BASE_URL}health`)
        expect(event.contexts?.trace?.data?.['http.target']).toBe('/health')
    })
})
