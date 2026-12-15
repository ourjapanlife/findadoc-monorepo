import { defineConfig } from 'vitest/config'

// Unit tests cover the plain functions in utils/. They need no Nuxt environment.
export default defineConfig({
    test: {
        include: ['tests/**/*.test.ts'],
        environment: 'node'
    }
})
