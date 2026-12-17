import { findadocWebEslint } from '@findadoc/web-base/eslint.shared.js'
import withNuxt from './.nuxt/eslint.config.mjs'

export default findadocWebEslint(withNuxt, {
    // Hook classes with no Tailwind meaning: the calendar's scoped styles and the clinic colour scope.
    unknownClassIgnores: ['^clinic-(calendar|theme)$']
})
