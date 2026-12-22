import { defineConfig, devices } from '@playwright/test'

// Load .env so AUTH0_* are available to shouldRunModerationTests() when running locally.
import 'dotenv/config'

import { shouldRunModerationTests } from './tests/e2e/fixtures'

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3001'

/**
 * Every spec signs in as the Auth0 test user, so they run in CI always and locally only when the
 * Auth0 test credentials are in `.env`. Chromium only: the specs edit the seeded directory.
 */
const signedInProjects = [
    {
        name: 'setup-moderator',
        testMatch: '**/auth.setup.ts',
        use: { ...devices['Desktop Chrome'] }
    },
    {
        name: 'chromium-moderator',
        dependencies: ['setup-moderator'],
        testIgnore: ['**/auth.setup.ts'],
        use: { ...devices['Desktop Chrome'], storageState: 'playwright/.auth/moderator.json' }
    }
]

export default defineConfig({
    testDir: './tests/e2e',
    fullyParallel: true,
    webServer: {
        command: 'pnpm dev:e2e',
        url: baseURL,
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
    projects: Boolean(process.env.CI) || shouldRunModerationTests() ? signedInProjects : []
})
