import { auth0Login, test as setup } from './fixtures'

/**
 * Signs the Auth0 test user in with the resource-owner grant and stores the token cookie the
 * admin app reads in testing mode. The signed-in project uses the saved state.
 */
setup('moderator sign-in', async ({ page, baseURL }) => {
    await page.goto(baseURL ?? 'http://localhost:3001/')
    await auth0Login(page)
    await page.context().storageState({ path: 'playwright/.auth/moderator.json' })
})
