import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Plain-function tests in tests/*.test.ts. They need no Nuxt environment; vitest.nuxt.config.ts runs the rest.
export default defineConfig({
    resolve: {
        alias: { '~': fileURLToPath(new URL('.', import.meta.url)) }
    },
    test: {
        include: ['tests/**/*.test.ts'],
        environment: 'node'
    }
})
