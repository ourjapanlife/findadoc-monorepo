import { configureGraphqlEndpoint } from '@findadoc/web-base/utils/graphqlEndpoint'

/**
 * Runs before the other plugins and the stores, so every `graphqlEndpoint()` call, on the
 * server and in the browser, follows `NUXT_USE_LOCAL_API` and testing mode.
 */
export default defineNuxtPlugin({
    name: 'graphql-endpoint',
    enforce: 'pre',
    setup() {
        const config = useRuntimeConfig().public
        configureGraphqlEndpoint({
            useLocalApi: config.NUXT_USE_LOCAL_API as string | undefined,
            isTestingMode: config.isTestingMode as string | undefined
        })
    }
})
