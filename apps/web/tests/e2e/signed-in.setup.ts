
import { auth0Login, consentDeniedCookie, test as setup } from './fixtures'

/**
 * Resource-owner login + cookies used by Nuxt testing mode (auth_token / id_token).
 * Saved storage state is consumed by the chromium-signed-in project. It also
 * stores a cookie choice, so the consent banner never covers the dashboard.
 */
setup('signed-in auth', async ({ page, baseURL }) => {
    const url = baseURL ?? 'http://localhost:4242/'
    await page.goto(url)
    await auth0Login(page)
    await page.context().addCookies([consentDeniedCookie(new URL(url).hostname)])
    await page.context().storageState({ path: 'playwright/.auth/signed-in.json' })
})
