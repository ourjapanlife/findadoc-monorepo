import { findadocWebEslint } from '@findadoc/web-base/eslint.shared.js'
import withNuxt from './.nuxt/eslint.config.mjs'

export default findadocWebEslint(withNuxt, {
    // The clinic colour scope on branded pages.
    unknownClassIgnores: ['^clinic-theme$']
})
