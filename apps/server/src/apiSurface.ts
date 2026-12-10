import type { ApolloServerPlugin } from '@apollo/server'
import { ApolloServerPluginLandingPageDisabled } from '@apollo/server/plugin/disabled'
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default'

/**
 * Introspection and the landing page Apollo serves on GET /. Production has neither: the Sandbox
 * loads scripts from Apollo's CDN. The schema is src/typeDefs/schema.graphql in the repository,
 * and a local API keeps both for development.
 */
export function apolloPublicSurface(isProduction: boolean): {
    introspection: boolean
    landingPage: ApolloServerPlugin
} {
    return isProduction
        ? { introspection: false, landingPage: ApolloServerPluginLandingPageDisabled() }
        : { introspection: true, landingPage: ApolloServerPluginLandingPageLocalDefault() }
}

/**
 * Headers on every API response. nosniff stops a browser from reading a JSON body as a script.
 * HSTS is sent only in production, where the API is served over https.
 */
export function apiSecurityHeaders(isProduction: boolean): Record<string, string> {
    const headers: Record<string, string> = {
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer'
    }
    if (isProduction) {
        headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains'
    }
    return headers
}
