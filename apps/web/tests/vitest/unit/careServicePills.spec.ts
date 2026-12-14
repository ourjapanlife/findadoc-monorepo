import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { CareService } from '@findadoc/graphql'
import CareServicePills from '~/components/search/CareServicePills.vue'
import LanguageChips from '~/components/search/LanguageChips.vue'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const en = JSON.parse(readFileSync(join(rootDir, 'i18n/locales/en.json'), 'utf8')) as {
    careServices: Record<string, string>
    search: Record<string, string>
}

function i18n() {
    return createI18n({
        legacy: false,
        locale: 'en-US',
        messages: { 'en-US': { careServices: en.careServices, search: en.search } },
        missingWarn: false,
        fallbackWarn: false
    })
}

function mountPills(services: CareService[] | null) {
    return mount(CareServicePills, { props: { services }, global: { plugins: [i18n()] } })
}

/** The heading that names a chip list through `aria-labelledby`. */
function headingOf(wrapper: ReturnType<typeof mount>) {
    const list = wrapper.get('ul')
    return wrapper.get(`[id="${list.attributes('aria-labelledby')}"]`)
}

describe('CareServicePills', () => {
    it('lists the services as tinted chips under a Services heading that names the list', () => {
        const wrapper = mountPills([CareService.Prep, CareService.StiTesting])

        expect(headingOf(wrapper).text()).toBe(en.careServices.listLabel)
        const chips = wrapper.findAll('li')
        expect(chips.map(chip => chip.text())).toEqual([en.careServices.stiTesting, en.careServices.prep])
        expect(chips.every(chip => chip.classes('chip-primary'))).toBe(true)
    })

    it('shows nothing when no service is known', () => {
        expect(mountPills([]).find('[data-testid="facility-care-services"]').exists()).toBe(false)
        expect(mountPills(null).find('[data-testid="facility-care-services"]').exists()).toBe(false)
    })
})

describe('LanguageChips', () => {
    // Already-translated display names: the component only lays them out.
    const names = ['English', 'Japanese']

    it('lists the languages as neutral chips under a Languages spoken heading', () => {
        const wrapper = mount(LanguageChips, { props: { names }, global: { plugins: [i18n()] } })

        expect(headingOf(wrapper).text()).toBe(en.search.languagesSpoken)
        expect(wrapper.findAll('li').map(chip => chip.text())).toEqual(names)
        expect(wrapper.find('li.chip-primary').exists()).toBe(false)
        expect(wrapper.find('[data-testid="facility-languages-caveat"]').exists()).toBe(false)
    })

    it('adds the clinic-language caveat on a clinic page', () => {
        const wrapper = mount(LanguageChips, {
            props: { names, clinicCaveat: true },
            global: { plugins: [i18n()] }
        })

        expect(wrapper.get('[data-testid="facility-languages-caveat"]').text()).toBe(en.search.clinicLanguagesCaveat)
    })

    it('shows nothing when no language is known', () => {
        expect(mount(LanguageChips, { props: { names: [] }, global: { plugins: [i18n()] } }).find('ul').exists())
            .toBe(false)
    })
})
