import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { Gender } from '@findadoc/graphql'
import type { Component } from 'vue'
import enUS from '~/i18n/locales/en.json'
import ModAdditionalInfoField from '~/components/moderation-panel/ModAdditionalInfoField.vue'
import ModJapaneseInsuranceField from '~/components/moderation-panel/ModJapaneseInsuranceField.vue'
import ModOpeningHoursField from '~/components/moderation-panel/ModOpeningHoursField.vue'
import ModPaymentOptionsField from '~/components/moderation-panel/ModPaymentOptionsField.vue'
import ModProfessionalGenderField from '~/components/moderation-panel/ModProfessionalGenderField.vue'
import ModSupportedLanguagesField from '~/components/moderation-panel/ModSupportedLanguagesField.vue'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

/** Fields a moderator may leave empty. The form says every unmarked field is required, so each says optional. */
const OPTIONAL_FIELDS: [string, Component, Record<string, unknown>][] = [
    ['gender', ModProfessionalGenderField, { modelValue: Gender.Unknown }],
    ['Japanese insurance', ModJapaneseInsuranceField, { choice: '', source: '' }],
    ['payment', ModPaymentOptionsField, { modelValue: [] }],
    ['opening hours', ModOpeningHoursField, { modelValue: [] }],
    ['visitor note', ModAdditionalInfoField, { english: '', japanese: '' }],
    ['supported languages', ModSupportedLanguagesField, { modelValue: [] }]
]

describe('optional moderation fields', () => {
    it.each(OPTIONAL_FIELDS)('marks %s as optional in its legend', (_name, component, props) => {
        const wrapper = mount(component, { props, global: { plugins: [i18n], stubs: { ModInputField: true } } })

        expect(wrapper.get('legend').text()).toContain(`(${i18n.global.t('modInputField.optional')})`)
    })
})
