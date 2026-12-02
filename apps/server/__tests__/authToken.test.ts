import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import fastifyJwt from '@fastify/jwt'
import {
    ANONYMOUS_USER_SUB,
    authenticateRequest,
    buildUserContext,
    initializeAuth,
    KeyServiceUnavailableError,
    loadTokenKey,
    type User
} from '../src/auth.js'

describe('bearer token check', () => {
    let app: FastifyInstance

    beforeAll(async () => {
        app = Fastify()
        await initializeAuth(app)
        app.get('/probe', async request => ({ sub: (request.user as User).sub }))
        await app.ready()
    })

    afterAll(async () => {
        await app.close()
    })

    it('treats a request with no Authorization header as the anonymous user', async () => {
        const response = await app.inject({ method: 'GET', url: '/probe' })

        expect(response.statusCode).toBe(200)
        expect(response.json()).toEqual({ sub: ANONYMOUS_USER_SUB })
    })

    it('answers 401 UNAUTHENTICATED for a token that is not a JWT', async () => {
        const response = await app.inject({
            method: 'GET',
            url: '/probe',
            headers: { authorization: 'Bearer not-a-real-token' }
        })

        expect(response.statusCode).toBe(401)
        expect(response.json()).toMatchObject({ errors: [{ extensions: { code: 'UNAUTHENTICATED' } }] })
    })

    it('answers 401 for an Authorization header with no token', async () => {
        const response = await app.inject({ method: 'GET', url: '/probe', headers: { authorization: 'Bearer' } })

        expect(response.statusCode).toBe(401)
    })
})

describe('buildUserContext() without a verified user', () => {
    it('does not throw when the request has no user', async () => {
        const ctx = await buildUserContext({ user: null } as unknown as FastifyRequest)

        expect(ctx.user.roles).toEqual([])
        expect(ctx.user.sub).toBeUndefined()
    })
})

/** A get-jwks style failure: an Error with a string code. */
function keyError(code: string): Error {
    return Object.assign(new Error('key lookup failed'), { code })
}

/** A well-formed RS256 token. Its signature is never checked, because the key lookup fails first. */
function wellFormedToken(): string {
    const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
    return `${part({ alg: 'RS256', typ: 'JWT', kid: 'fake-kid' })}.${part({ sub: 'auth0|fake' })}.c2lnbmF0dXJl`
}

async function appWithKeyLoader(loadKey: () => Promise<string>): Promise<FastifyInstance> {
    const app = Fastify()
    await app.register(fastifyJwt, {
        decode: { complete: true },
        secret: async () => loadTokenKey(loadKey)
    })
    app.addHook('preHandler', authenticateRequest)
    app.get('/probe', async () => ({ ok: true }))
    await app.ready()
    return app
}

describe('loadTokenKey()', () => {
    it('returns the key when the lookup succeeds', async () => {
        await expect(loadTokenKey(async () => 'public-key')).resolves.toBe('public-key')
    })

    it('keeps a token whose kid is not in the key set a token error', async () => {
        await expect(loadTokenKey(() => Promise.reject(keyError('JWK_NOT_FOUND'))))
            .rejects.toMatchObject({ code: 'JWK_NOT_FOUND' })
    })

    it('keeps a token from a domain we do not trust a token error', async () => {
        await expect(loadTokenKey(() => Promise.reject(keyError('DOMAIN_NOT_ALLOWED'))))
            .rejects.not.toBeInstanceOf(KeyServiceUnavailableError)
    })

    it('reports a failed key request as the key service being unavailable', async () => {
        await expect(loadTokenKey(() => Promise.reject(keyError('JWKS_REQUEST_FAILED'))))
            .rejects.toBeInstanceOf(KeyServiceUnavailableError)
    })

    it('reports a network failure with no code as the key service being unavailable', async () => {
        await expect(loadTokenKey(() => Promise.reject(new TypeError('fetch failed'))))
            .rejects.toMatchObject({ name: 'KeyServiceUnavailableError', code: 'KEY_FETCH_FAILED' })
    })
})

describe('bearer token check when the signing keys cannot be loaded', () => {
    it('answers 503, not 401, when the key request fails', async () => {
        const app = await appWithKeyLoader(() => Promise.reject(keyError('JWKS_REQUEST_FAILED')))
        const response = await app.inject({
            method: 'GET',
            url: '/probe',
            headers: { authorization: `Bearer ${wellFormedToken()}` }
        })
        await app.close()

        expect(response.statusCode).toBe(503)
        expect(response.json()).toMatchObject({ errors: [{ extensions: { code: 'SERVICE_UNAVAILABLE' } }] })
    })

    it('still answers 401 when the token names a key that is not in the set', async () => {
        const app = await appWithKeyLoader(() => Promise.reject(keyError('JWK_NOT_FOUND')))
        const response = await app.inject({
            method: 'GET',
            url: '/probe',
            headers: { authorization: `Bearer ${wellFormedToken()}` }
        })
        await app.close()

        expect(response.statusCode).toBe(401)
        expect(response.json()).toMatchObject({ errors: [{ extensions: { code: 'UNAUTHENTICATED' } }] })
    })
})
