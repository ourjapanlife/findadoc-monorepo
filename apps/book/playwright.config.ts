import { defineConfig, devices } from '@playwright/test'

/**
 * Patients book on the local API. The specs that book real times on the seeded showcase run in
 * Chromium only (bookingFlow.spec.ts, onlineConsultBooking.spec.ts). The clinic hostname test also
 * needs the site's e2e server (E2E_SITE_URL).
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3003'

function buildProjects(ciBrowsers: boolean) {
    const browserDefs = ciBrowsers
        ? [
            { name: 'chromium', device: devices['Desktop Chrome'] },
            { name: 'firefox', device: devices['Desktop Firefox'] },
            { name: 'webkit', device: devices['Desktop Safari'] }
        ]
        : [{ name: 'chromium', device: devices['Desktop Chrome'] }]

    return browserDefs.map(({ name, device }) => ({ name, use: { ...device } }))
}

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
    projects: buildProjects(Boolean(process.env.CI))
})
