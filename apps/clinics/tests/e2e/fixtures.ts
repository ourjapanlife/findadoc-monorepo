import { test as base, expect, type BrowserContext, type Page, type Request } from '@playwright/test'

import { PRODUCTION_GRAPHQL_URL } from '@findadoc/web-base/utils/graphqlEndpoint'
import { graphqlOperation } from './graphqlRequest'

/** Run the specs: always in CI; locally only when Auth0 credentials are present. */
export function shouldRunSignedInTests(): boolean {
    if (process.env.CI) return true
    return !!process.env.AUTH0_USERNAME
      && !!process.env.AUTH0_PASSWORD
      && !!process.env.AUTH0_CLIENTID
      && !!process.env.AUTH0_CLIENTSECRET
}

// Normalize AUTH0_DOMAIN from .env (often includes https:// and trailing slash).
const auth0Host = (process.env.AUTH0_DOMAIN || 'findadoc.jp.auth0.com')
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')

/** Default API scopes for the signed-in e2e user (must match Auth0 API + app grants). Override with AUTH0_SCOPE. */
const defaultAuth0ResourceOwnerScope = [
    'openid',
    'profile',
    'email',
    'read:submissions',
    'write:submissions',
    'delete:submissions',
    'read:facilities',
    'write:facilities',
    'delete:facilities',
    'read:healthcareprofessionals',
    'write:healthcareprofessionals',
    'delete:healthcareprofessionals',
    'read:profile',
    'write:posts',
    'read:reservations',
    'write:reservations'
].join(' ')

/**
 * Log in via Auth0 resource owner password grant and set auth cookies on the page context.
 * Only call when AUTH0_* env vars are set. The clinics app reads `auth_token` in testing mode.
 */
export async function auth0Login(page: Page) {
    const username = process.env.AUTH0_USERNAME
    const password = process.env.AUTH0_PASSWORD
    const clientId = process.env.AUTH0_CLIENTID
    const clientSecret = process.env.AUTH0_CLIENTSECRET
    if (!username || !password || !clientId || !clientSecret) {
        throw new Error('Auth0 login requires AUTH0_USERNAME, AUTH0_PASSWORD, AUTH0_CLIENTID, AUTH0_CLIENTSECRET')
    }

    const audience = process.env.AUTH0_AUDIENCE || 'findadoc'
    const scope = process.env.AUTH0_SCOPE || defaultAuth0ResourceOwnerScope

    const response = await page.context().request.post(`https://${auth0Host}/oauth/token`, {
        data: {
            // eslint-disable-next-line camelcase
            grant_type: 'password',
            connection: 'Username-Password-Authentication',
            audience,
            username,
            password,
            scope,
            // eslint-disable-next-line camelcase
            client_id: clientId,
            // eslint-disable-next-line camelcase
            client_secret: clientSecret
        }
    })
    if (!response.ok()) {
        const body = await response.text()
        throw new Error(`Auth0 token request failed: ${response.status()} ${body}`)
    }
    const body = await response.json() as { access_token: string }
    await page.context().addCookies([
        { name: 'auth_token', value: body.access_token, domain: 'localhost', path: '/' }
    ])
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
 * current test's guard. The specs sign in as a real Auth0 user who owns the showcase clinic, so a
 * server under test that points at production would change real bookings. Call it on any context a spec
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
            `The page called ${PRODUCTION_API_HOST}. Start the clinics app and the site with NUXT_USE_LOCAL_API=true.`
        ).toEqual([])
    }, { auto: true }]
})

export { expect }
