import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { JapaneseInsurance } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'
import JapaneseInsuranceNote from '~/components/search/JapaneseInsuranceNote.vue'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

function mountNote(value: JapaneseInsurance | null, guideLink?: boolean) {
    return mount(JapaneseInsuranceNote, {
        props: { value, guideLink },
        global: { plugins: [i18n], stubs: { NuxtLink: { template: '<a><slot /></a>' } } }
    })
}

describe('JapaneseInsuranceNote (#18)', () => {
    it('shows a clinic that takes Japanese insurance as a pill under the insurance heading, with no guide link', () => {
        const wrapper = mountNote(JapaneseInsurance.Accepted)

        expect(wrapper.text()).toContain('Japanese health insurance')
        expect(wrapper.get('[data-testid="japanese-insurance-accepted"]').text()).toBe('Takes it')
        expect(wrapper.find('[data-testid="japanese-insurance-guide-link"]').exists()).toBe(false)
    })

    it('shows a self-pay clinic as a pill with a link to the insurance guide', () => {
        const wrapper = mountNote(JapaneseInsurance.NotAccepted)

        expect(wrapper.get('[data-testid="japanese-insurance-not-accepted"]').text()).toBe('Self-pay only')
        expect(wrapper.find('[data-testid="japanese-insurance-guide-link"]').exists()).toBe(true)
    })

    it('gives both answers the same neutral chip', () => {
        const accepted = mountNote(JapaneseInsurance.Accepted).get('[data-testid="japanese-insurance-accepted"]')
        const selfPay = mountNote(JapaneseInsurance.NotAccepted).get('[data-testid="japanese-insurance-not-accepted"]')

        expect(accepted.classes()).toEqual(selfPay.classes())
    })

    it('keeps the pill but drops the guide link on a search card, which is one big link', () => {
        const wrapper = mountNote(JapaneseInsurance.NotAccepted, false)

        expect(wrapper.find('[data-testid="japanese-insurance-not-accepted"]').exists()).toBe(true)
        expect(wrapper.find('[data-testid="japanese-insurance-guide-link"]').exists()).toBe(false)
    })

    it('shows nothing when nobody has checked', () => {
        expect(mountNote(null).html()).not.toContain('japanese-insurance')
    })
})
