/// <reference types="vitest/globals" />
import { expect } from 'chai'
import {
    clientGraphqlEndpoint,
    configureGraphqlEndpoint,
    graphqlEndpoint,
    LOCAL_GRAPHQL_URL,
    PRODUCTION_GRAPHQL_URL
} from '@findadoc/web-base/utils/graphqlEndpoint'

describe('graphqlEndpoint', () => {
    // The Nuxt test environment runs the endpoint plugin. Pin both flags off so a runner with
    // NUXT_IS_TESTING_MODE or NUXT_USE_LOCAL_API set does not change the defaults below.
    beforeEach(() => {
        configureGraphqlEndpoint({ useLocalApi: '', isTestingMode: '' })
    })

    afterEach(() => {
        configureGraphqlEndpoint(null)
        vi.unstubAllEnvs()
    })

    it('uses production when the local-api flag is unset, empty, or a quoted empty string', () => {
        expect(graphqlEndpoint(undefined)).to.equal(PRODUCTION_GRAPHQL_URL)
        expect(graphqlEndpoint(null)).to.equal(PRODUCTION_GRAPHQL_URL)
        expect(graphqlEndpoint('')).to.equal(PRODUCTION_GRAPHQL_URL)
        expect(graphqlEndpoint('""')).to.equal(PRODUCTION_GRAPHQL_URL)
        expect(graphqlEndpoint("''")).to.equal(PRODUCTION_GRAPHQL_URL)
        expect(graphqlEndpoint('false')).to.equal(PRODUCTION_GRAPHQL_URL)
        expect(graphqlEndpoint('0')).to.equal(PRODUCTION_GRAPHQL_URL)
        expect(graphqlEndpoint(false)).to.equal(PRODUCTION_GRAPHQL_URL)
    })

    it('uses the local server when NUXT_USE_LOCAL_API is on', () => {
        expect(graphqlEndpoint('true')).to.equal(LOCAL_GRAPHQL_URL)
        expect(graphqlEndpoint('1')).to.equal(LOCAL_GRAPHQL_URL)
        expect(graphqlEndpoint(true)).to.equal(LOCAL_GRAPHQL_URL)
    })

    it('reads NUXT_USE_LOCAL_API from the environment when no runtime config is set, as at generate time', () => {
        // Generate time has no plugin, so clear the runtime config the test environment set.
        configureGraphqlEndpoint(null)
        vi.stubEnv('NUXT_USE_LOCAL_API', undefined)
        vi.stubEnv('NUXT_IS_TESTING_MODE', undefined)
        expect(graphqlEndpoint()).to.equal(PRODUCTION_GRAPHQL_URL)

        vi.stubEnv('NUXT_USE_LOCAL_API', 'true')
        expect(graphqlEndpoint()).to.equal(LOCAL_GRAPHQL_URL)

        vi.stubEnv('NUXT_USE_LOCAL_API', undefined)
        vi.stubEnv('NUXT_IS_TESTING_MODE', 'true')
        expect(graphqlEndpoint()).to.equal(LOCAL_GRAPHQL_URL)
    })
})

describe('clientGraphqlEndpoint', () => {
    it('uses the local server in testing mode even when NUXT_USE_LOCAL_API is unset', () => {
        expect(clientGraphqlEndpoint({ useLocalApi: undefined, isTestingMode: 'true' })).to.equal(LOCAL_GRAPHQL_URL)
        expect(clientGraphqlEndpoint({ useLocalApi: 'false', isTestingMode: true })).to.equal(LOCAL_GRAPHQL_URL)
    })

    it('follows NUXT_USE_LOCAL_API outside testing mode', () => {
        expect(clientGraphqlEndpoint({ useLocalApi: 'true', isTestingMode: undefined })).to.equal(LOCAL_GRAPHQL_URL)
        expect(clientGraphqlEndpoint({ useLocalApi: undefined, isTestingMode: '' })).to.equal(PRODUCTION_GRAPHQL_URL)
    })
})

describe('graphqlEndpoint with runtime config', () => {
    afterEach(() => {
        configureGraphqlEndpoint(null)
    })

    it('uses the configured flags when no flag is passed, as in the browser', () => {
        configureGraphqlEndpoint({ useLocalApi: 'true', isTestingMode: undefined })
        expect(graphqlEndpoint()).to.equal(LOCAL_GRAPHQL_URL)
    })

    it('uses the local server for a configured testing mode without NUXT_USE_LOCAL_API', () => {
        configureGraphqlEndpoint({ useLocalApi: undefined, isTestingMode: 'true' })
        expect(graphqlEndpoint()).to.equal(LOCAL_GRAPHQL_URL)
    })

    it('uses production when the runtime config turns neither flag on', () => {
        configureGraphqlEndpoint({ useLocalApi: '', isTestingMode: '' })
        expect(graphqlEndpoint()).to.equal(PRODUCTION_GRAPHQL_URL)
    })
})
