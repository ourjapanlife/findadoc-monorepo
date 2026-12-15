import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Unit tests cover the plain functions in utils/. They need no Nuxt environment.
export default defineConfig({
    resolve: {
        alias: { '~': fileURLToPath(new URL('.', import.meta.url)) }
    },
    test: {
        include: ['tests/**/*.test.ts'],
        environment: 'node'
    }
})
