import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify'
import { ANONYMOUS_USER_SUB, buildUserContext, initializeAuth, type User } from '../src/auth.js'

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
