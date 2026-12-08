/**
 * GraphQL origin. Used by the runtime client (`initializeGqlClient`) and by
 * generate-time listing (`nuxi generate` hooks) which cannot call
 * `useRuntimeConfig`.
 *
 * Testing mode always uses the local API (see `clientGraphqlEndpoint`).
 */
export const PRODUCTION_GRAPHQL_URL = 'https://api.findadoc.jp'
export const LOCAL_GRAPHQL_URL = 'http://127.0.0.1:4000'

function flagIsOn(value: string | boolean | undefined | null): boolean {
    if (typeof value === 'boolean') {
        return value
    }

    const clean = value?.replace(/^["']|["']$/g, '').trim() ?? ''
    return clean !== '' && clean !== 'false' && clean !== '0'
}

type EndpointFlags = {
    useLocalApi: string | boolean | undefined | null
    isTestingMode: string | boolean | undefined | null
}

let configuredFlags: EndpointFlags | null = null

/**
 * Called once by `plugins/00.graphql-endpoint.ts` with the runtime config. In the browser
 * `process.env` has no `NUXT_*` values, so without this every `graphqlEndpoint()` call there
 * (city lists, hub pages) went to production, even in a Playwright run on the local API.
 */
export function configureGraphqlEndpoint(flags: EndpointFlags | null): void {
    configuredFlags = flags
}

function localApiByDefault(): boolean {
    const flags = configuredFlags ?? {
        useLocalApi: process.env.NUXT_USE_LOCAL_API,
        isTestingMode: process.env.NUXT_IS_TESTING_MODE
    }
    return flagIsOn(flags.useLocalApi) || flagIsOn(flags.isTestingMode)
}

/**
 * Pass the flag in when you have it. Omit it to use the runtime config the plugin set, or,
 * at generate time, `NUXT_USE_LOCAL_API` and `NUXT_IS_TESTING_MODE` from the environment.
 */
export function graphqlEndpoint(useLocalApi: string | boolean | undefined | null = localApiByDefault()): string {
    return flagIsOn(useLocalApi) ? LOCAL_GRAPHQL_URL : PRODUCTION_GRAPHQL_URL
}

/**
 * The origin the browser client sends reads and writes to. Testing mode takes the bearer
 * token from the `auth_token` cookie that Playwright sets for the Auth0 test user, and that
 * user is a moderator. A testing-mode server without `NUXT_USE_LOCAL_API` sent the moderation
 * specs' edits to production, so testing mode always uses the local API.
 */
export function clientGraphqlEndpoint(options: EndpointFlags): string {
    return graphqlEndpoint(flagIsOn(options.useLocalApi) || flagIsOn(options.isTestingMode))
}
