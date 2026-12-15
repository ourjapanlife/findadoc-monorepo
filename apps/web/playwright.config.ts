import { defineConfig, devices } from '@playwright/test'

// Load .env so AUTH0_* etc. are available for shouldRunSignedInTests() when running locally
import 'dotenv/config'

import { consentDeniedCookie, shouldRunSignedInTests } from './tests/e2e/fixtures'

// Specs that need the Auth0 test user: the clinic dashboard it owns in the local seed.
// Moderation specs are in apps/admin.
const signedInSpecGlobs = ['**/clinicDashboard.spec.ts']
const signedInSetupGlob = '**/signed-in.setup.ts'

/** CI always runs the signed-in specs (expects secrets); locally only when Auth0 env is complete. */
const runSignedInSuite = Boolean(process.env.CI) || shouldRunSignedInTests()

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:4242'

/**
 * Every spec except consent.spec.ts starts with a stored cookie choice, so the
 * banner (shown to undecided visitors on builds with a Google tag) never covers
 * what a test clicks. consent.spec.ts clears this and starts undecided.
 */
const consentDecided = {
    cookies: [consentDeniedCookie(new URL(baseURL).hostname)],
    origins: []
}

function buildProjects(ciBrowsers: boolean) {
    const browserDefs = ciBrowsers
        ? [
            { name: 'chromium', device: devices['Desktop Chrome'] },
            { name: 'firefox', device: devices['Desktop Firefox'] },
            { name: 'webkit', device: devices['Desktop Safari'] }
        ]
        : [{ name: 'chromium', device: devices['Desktop Chrome'] }]

    if (!runSignedInSuite) {
        return browserDefs.map(({ name, device }) => ({
            name,
            use: { ...device, storageState: consentDecided },
            testIgnore: [signedInSetupGlob, ...signedInSpecGlobs]
        }))
    }

    return [
        {
            name: 'setup-signed-in',
            testMatch: signedInSetupGlob,
            use: { ...devices['Desktop Chrome'] }
        },
        ...browserDefs.map(({ name, device }) => ({
            name,
            use: { ...device, storageState: consentDecided },
            testIgnore: [...signedInSpecGlobs, signedInSetupGlob]
        })),
        {
            name: 'chromium-signed-in',
            dependencies: ['setup-signed-in'],
            testMatch: signedInSpecGlobs,
            testIgnore: [signedInSetupGlob],
            use: {
                ...devices['Desktop Chrome'],
                storageState: 'playwright/.auth/signed-in.json'
            }
        }
    ]
}

export default defineConfig({
    testDir: './tests/e2e',
    fullyParallel: true,
    webServer: {
        command: 'pnpm dev:e2e',
        url: 'http://localhost:4242',
        reuseExistingServer: true,
        timeout: 120000
    },
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 2 : undefined,
    reporter: process.env.CI
        ? [
            ['list'],
            ['json', { outputFile: 'results.json' }],
            ['html', { outputFolder: 'playwright-report' }]]
        : 'html',
    use: {
        baseURL,
        trace: 'on-first-retry',
        actionTimeout: 10000,
        navigationTimeout: 30000
    },
    timeout: 60000,
    expect: { timeout: 10000 },
    projects: buildProjects(Boolean(process.env.CI))
})
