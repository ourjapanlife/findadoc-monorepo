import { auth0Login, test as setup } from './fixtures'

/**
 * Signs the Auth0 test user in with the resource-owner grant and stores the token cookie the
 * clinics app reads in testing mode. The signed-in project uses the saved state, and
 * clinicDashboard.spec.ts makes that user an owner of the showcase clinic.
 */
setup('clinic owner sign-in', async ({ page, baseURL }) => {
    await page.goto(baseURL ?? 'http://localhost:3002/')
    await auth0Login(page)
    await page.context().storageState({ path: 'playwright/.auth/clinic-owner.json' })
})
