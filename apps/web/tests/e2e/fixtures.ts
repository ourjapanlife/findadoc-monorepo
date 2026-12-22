import { test as base, expect, type BrowserContext, type Request } from '@playwright/test'

import { PRODUCTION_GRAPHQL_URL } from '@findadoc/web-base/utils/graphqlEndpoint'
import { graphqlOperation } from './graphqlRequest'

/** A stored "denied" cookie choice, so the consent banner stays closed in specs that are not about it. */
export function consentDeniedCookie(domain: string) {
    return {
        name: 'fad_consent',
        value: 'denied',
        domain,
        path: '/',
        expires: -1,
        httpOnly: false,
        secure: false,
        sameSite: 'Lax' as const
    }
}

const PRODUCTION_API_HOST = new URL(PRODUCTION_GRAPHQL_URL).hostname

/** Operation name only: the variables can hold the names and notes the specs type. */
function blockedRequestLabel(request: Request): string {
    let query: string
    try {
        query = graphqlOperation(request)?.query ?? ''
    } catch {
        // A body that is not JSON has no operation name.
        query = ''
    }
    const operation = /\b(query|mutation)\s+(\w+)/.exec(query)
    return `${request.method()} ${operation ? `${operation[1]} ${operation[2]}` : new URL(request.url()).pathname}`
}

// Requests blocked during the current test, from its own context and any it opened.
let blockedThisTest: string[] = []

/**
 * Aborts every request from this context to the production API and records it for the
 * current test's guard. The specs sign in as a real Auth0 moderator, so a server under test
 * that points at production would rename real facilities. Call it on any context a spec
 * opens with `browser.newContext`.
 */
export async function blockProductionApi(context: BrowserContext): Promise<void> {
    await context.route(url => url.hostname === PRODUCTION_API_HOST, async route => {
        blockedThisTest.push(blockedRequestLabel(route.request()))
        await route.abort('blockedbyclient')
    })
}

/**
 * Every spec imports `test` from here. The automatic guard fails the test when the page
 * tried to reach api.findadoc.jp, which means the web server is not on the local API.
 * Page-level mocks must not match the production host: `route.continue()` in a page route
 * skips this context route.
 */
export const test = base.extend<{ productionApiGuard: undefined }>({
    productionApiGuard: [async ({ context }, use) => {
        blockedThisTest = []
        await blockProductionApi(context)
        await use(undefined)
        expect(
            blockedThisTest,
            `The page called ${PRODUCTION_API_HOST}. Start the web server with NUXT_USE_LOCAL_API=true.`
        ).toEqual([])
    }, { auto: true }]
})

export { expect }
