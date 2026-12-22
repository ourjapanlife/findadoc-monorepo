import { defineVitestConfig } from '@nuxt/test-utils/config'

// Component, composable, and Pinia store tests. They run in a Nuxt environment on jsdom.
export default defineVitestConfig({
    test: {
        globals: true,
        setupFiles: './tests/setup.ts',
        // Nuxt boots in a beforeAll hook. On a CI runner shared with the other apps' suites it
        // can take longer than vitest's 10 s default, so the boot gets its own budget.
        hookTimeout: 60000,
        environment: 'nuxt',
        environmentOptions: {
            nuxt: { domEnvironment: 'jsdom' }
        },
        include: ['tests/vitest/**/*.spec.ts'],
        exclude: ['node_modules']
    }
})
