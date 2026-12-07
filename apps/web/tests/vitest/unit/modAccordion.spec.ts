import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ModAccordion from '~/components/moderation-panel/ModAccordion.vue'

describe('ModAccordion', () => {
    it('keeps its heading out of the summary toggle and names the section with it', () => {
        const wrapper = mount(ModAccordion, {
            props: { title: 'Contact information' },
            attrs: { class: 'mod-facility-section' },
            slots: { default: '<p>Fields</p>' }
        })
        const heading = wrapper.get('h3')
        const details = wrapper.get('details')

        expect(heading.text()).toBe('Contact information')
        expect(details.find('summary h3').exists()).toBe(false)
        expect(details.get('summary').text()).toBe('Contact information')
        expect(details.attributes('aria-labelledby')).toBe(heading.attributes('id'))
        expect(details.classes()).toContain('mod-facility-section')
    })

    it('uses the heading level the page asks for', () => {
        const wrapper = mount(ModAccordion, { props: { title: 'Professionals', headingLevel: 2 } })

        expect(wrapper.get('h2').text()).toBe('Professionals')
    })
})
