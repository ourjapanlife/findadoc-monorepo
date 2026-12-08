import { afterEach, describe, expect, it, vi } from 'vitest'
import { graphQLClientRequestWithRetry, type GraphQLRequestFunction } from '@findadoc/web-base/utils/graphql'
import { authBearerToken, setAuthTokenProvider } from '@findadoc/web-base/utils/authToken'

function recordingRequest() {
    const headers: (HeadersInit | undefined)[] = []
    const request: GraphQLRequestFunction<{ x: number }> = async ({ requestHeaders }) => {
        headers.push(requestHeaders)
        return { x: 1 }
    }
    return { headers, request }
}

describe('auth token provider', () => {
    afterEach(() => {
        setAuthTokenProvider(undefined)
    })

    it('sends no token when the app registers no provider', async () => {
        setAuthTokenProvider(undefined)
        const { headers, request } = recordingRequest()

        await graphQLClientRequestWithRetry(request, 'query Q { x }', {})

        expect(await authBearerToken()).toBeUndefined()
        expect(headers).toEqual([{ authorization: '' }])
    })

    it('sends the token from the registered provider as a bearer token', async () => {
        setAuthTokenProvider(async () => 'test-token')
        const { headers, request } = recordingRequest()

        await graphQLClientRequestWithRetry(request, 'query Q { x }', {})

        expect(headers).toEqual([{ authorization: 'Bearer test-token' }])
    })

    it('does not ask the provider for a public read', async () => {
        const provider = vi.fn(async () => 'test-token')
        setAuthTokenProvider(provider)
        const { headers, request } = recordingRequest()

        await graphQLClientRequestWithRetry(request, 'query Q { x }', {}, { skipAuth: true })

        expect(provider).not.toHaveBeenCalled()
        expect(headers).toEqual([{ authorization: '' }])
    })
})
