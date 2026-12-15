import { findadocWebEslint } from '@findadoc/web-base/eslint.shared.js'
import withNuxt from './.nuxt/eslint.config.mjs'

export default findadocWebEslint(withNuxt, {
    // Moderation hook classes with no Tailwind meaning: selector hooks for tests and the
    // preview-mode rules in the layer's tailwind.css (`.mod-edit-only`).
    unknownClassIgnores: [
        '^mod-',
        '^(displayed-section-header|facility-hp-topbar-actions|google-maps-section)$',
        '^(input-fields|link-hover|name-locale-input-fields|profile-icon)$'
    ]
})
