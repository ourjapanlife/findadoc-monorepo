import { findadocWebEslint } from './eslint.shared.js'
import withNuxt from './.nuxt/eslint.config.mjs'

export default findadocWebEslint(withNuxt, {
    // The locale list was exempt from the stylistic rules in the site config. It keeps that.
    stylisticIgnores: ['./i18n/localeList.ts']
})
