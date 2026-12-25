import { describe, expect, it, vi } from 'vitest'
import type { Context } from 'aws-lambda'
import { handler } from '../src/lambda.js'
import * as patientNotices from '../src/booking/patientNotices.js'
import { PATIENT_NOTICES_TASK } from '../src/scheduledTask.js'

// The shape a Lambda Function URL sends (payload format 2.0).
function functionUrlEvent(method: string, path: string, body?: unknown, query?: Record<string, string>) {
    const search = new URLSearchParams(query)

    return {
        version: '2.0',
        routeKey: '$default',
        rawPath: path,
        rawQueryString: search.toString(),
        // Function URLs send the decoded values here, and the library reads this field.
        queryStringParameters: query,
        headers: {
            'content-type': 'application/json',
            host: 'example.lambda-url.ap-northeast-1.on.aws',
            'x-request-id': 'lambda-test'
        },
        requestContext: {
            accountId: 'anonymous',
            apiId: 'example',
            domainName: 'example.lambda-url.ap-northeast-1.on.aws',
            domainPrefix: 'example',
            http: { method, path, protocol: 'HTTP/1.1', sourceIp: '203.0.113.1', userAgent: 'vitest' },
            requestId: 'lambda-test',
            routeKey: '$default',
            stage: '$default',
            time: '25/Oct/2026:00:00:00 +0000',
            timeEpoch: 1_793_000_000_000
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        isBase64Encoded: false
    }
}

const context = { awsRequestId: 'lambda-test', getRemainingTimeInMillis: () => 10_000 } as unknown as Context

/** An HTTP response from the handler. The scheduled task returns counts instead. */
async function http(event: ReturnType<typeof functionUrlEvent>) {
    const response = await handler(event as never, context)
    if (!('statusCode' in response)) {
        throw new Error('expected an HTTP response')
    }
    return response
}

describe('Lambda handler', () => {
    it('answers the health check', async () => {
        const response = await http(functionUrlEvent('GET', '/health'))

        expect(response.statusCode).toBe(200)
    })

    it('runs a GraphQL search through the same Fastify app as the server', async () => {
        const response = await http(functionUrlEvent('POST', '/', {
            query: '{ facilities(filters: { limit: 1 }) { id } facilitiesTotalCount(filters: {}) }'
        }))
        const body = JSON.parse(response.body as string)

        expect(response.statusCode).toBe(200)
        expect(body.errors).toBeUndefined()
        expect(Array.isArray(body.data.facilities)).toBe(true)
        expect(typeof body.data.facilitiesTotalCount).toBe('number')
    })

    // A GraphQL GET carries commas in the query and in the variables JSON. The library used
    // to split those values into arrays, so Apollo refused every public directory read.
    it('runs a GraphQL GET whose query and variables contain commas', async () => {
        const response = await http(functionUrlEvent('GET', '/', undefined, {
            query: 'query Page($filters: FacilitySearchFilters!, $countFilters: FacilitySearchFilters!) '
                + '{ facilities(filters: $filters) { id } facilitiesTotalCount(filters: $countFilters) }',
            variables: JSON.stringify({ filters: { limit: 1, offset: 0 }, countFilters: {} })
        }))
        const body = JSON.parse(response.body as string)

        expect(response.statusCode).toBe(200)
        expect(body.errors).toBeUndefined()
        expect(Array.isArray(body.data.facilities)).toBe(true)
    })

    it('runs the patient notice retry for the schedule input, and never for an HTTP request', async () => {
        // Stubbed: a real run would send other test files' notices.
        const counts = { sent: 1, retrying: 0, gaveUp: 0, stale: 0 }
        const deliver = vi.spyOn(patientNotices, 'deliverPatientNotices').mockResolvedValue(counts)
        try {
            expect(await handler({ findadocTask: PATIENT_NOTICES_TASK }, context)).toEqual(counts)
            expect(deliver).toHaveBeenCalledTimes(1)
            // The run stops before the Lambda's own timeout.
            expect(deliver.mock.calls[0]?.[0]?.remainingMs?.()).toBe(10_000)

            // A request whose body names the task is still a request.
            const response = await http(functionUrlEvent('POST', '/', { findadocTask: PATIENT_NOTICES_TASK }))
            expect(response.statusCode).not.toBe(200)
            expect(deliver).toHaveBeenCalledTimes(1)
        } finally {
            deliver.mockRestore()
        }
    })
})
