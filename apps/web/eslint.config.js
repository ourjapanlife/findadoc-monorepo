import { findadocWebEslint } from '@findadoc/web-base/eslint.shared.js'
import withNuxt from './.nuxt/eslint.config.mjs'

// The app tsconfig excludes server/. Point typed linting at Nuxt's server project.
const serverFiles = {
    files: ['server/**/*.ts'],
    languageOptions: {
        parserOptions: {
            project: './.nuxt/tsconfig.server.json'
        }
    }
}

export default findadocWebEslint(withNuxt, {
    // Hook classes with no Tailwind meaning: scoped-style and selector hooks,
    // and `gmp-clickable`, which the Google Maps marker API reads.
    unknownClassIgnores: [
        '^mod-',
        '^clinic-(calendar|theme)$',
        '^gmp-clickable$',
        '^(displayed-section-header|facility-hp-topbar-actions|google-maps-section)$',
        '^(input-fields|link-hover|name-locale-input-fields|profile-icon)$'
    ]
}, serverFiles)
