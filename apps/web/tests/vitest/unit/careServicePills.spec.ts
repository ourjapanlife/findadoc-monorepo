import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import { CareService } from '@findadoc/graphql'
import CareServicePills from '~/components/search/CareServicePills.vue'

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '../../..')
const en = JSON.parse(readFileSync(join(rootDir, 'i18n/locales/en.json'), 'utf8')) as {
    careServices: Record<string, string>
}

function mountPills(services: CareService[] | null) {
    const i18n = createI18n({
        legacy: false,
        locale: 'en-US',
        messages: { 'en-US': { careServices: en.careServices } },
        missingWarn: false,
        fallbackWarn: false
    })
    return mount(CareServicePills, { props: { services }, global: { plugins: [i18n] } })
}

describe('CareServicePills', () => {
    it('shows a Services label that names the list, and the services as tinted chips', () => {
        const wrapper = mountPills([CareService.Prep, CareService.StiTesting])

        const label = wrapper.get('[data-testid="facility-care-services-label"]')
        expect(label.text()).toBe(en.careServices.listLabel)

        const list = wrapper.get('ul')
        expect(list.attributes('aria-labelledby')).toBe(label.attributes('id'))

        const chips = wrapper.findAll('li')
        expect(chips.map(chip => chip.text())).toEqual([en.careServices.stiTesting, en.careServices.prep])
        expect(chips.every(chip => chip.classes('chip-primary'))).toBe(true)
    })

    it('shows nothing when no service is known', () => {
        expect(mountPills([]).find('[data-testid="facility-care-services"]').exists()).toBe(false)
        expect(mountPills(null).find('[data-testid="facility-care-services"]').exists()).toBe(false)
    })
})
