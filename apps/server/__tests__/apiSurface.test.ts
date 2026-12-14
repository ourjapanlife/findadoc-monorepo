import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled'
import { apiSecurityHeaders, apolloPublicSurface } from '../src/apiSurface.js'
import { serverUrl } from './testSetup.test.js'

describe('apolloPublicSurface', () => {
    it('turns off introspection and the Sandbox landing page in production', () => {
        const surface = apolloPublicSurface(true)

        expect(surface.introspection).toBe(false)
        expect(surface.landingPage).toEqual(ApolloServerPluginLandingPageDisabled())
    })

    it('keeps both for a local API', () => {
        const surface = apolloPublicSurface(false)

        expect(surface.introspection).toBe(true)
        expect(surface.landingPage).not.toEqual(ApolloServerPluginLandingPageDisabled())
    })
})

describe('apiSecurityHeaders', () => {
    it('sends HSTS and nosniff in production', () => {
        expect(apiSecurityHeaders(true)).toMatchObject({
            'strict-transport-security': 'max-age=31536000; includeSubDomains',
            'x-content-type-options': 'nosniff'
        })
    })

    it('leaves HSTS off a local http API', () => {
        expect(apiSecurityHeaders(false)['strict-transport-security']).toBeUndefined()
    })

    it('puts nosniff on GraphQL and health responses', async () => {
        const graphql = await request(serverUrl).post('/').send({ query: '{ __typename }' })
        const health = await request(serverUrl).get('/health')

        expect(graphql.headers['x-content-type-options']).toBe('nosniff')
        expect(health.headers['x-content-type-options']).toBe('nosniff')
    })
})
