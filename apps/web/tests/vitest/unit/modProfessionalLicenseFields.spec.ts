import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { createI18n } from 'vue-i18n'
import { Degree } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'
import ModProfessionalLicenseFields from '~/components/moderation-panel/ModProfessionalLicenseFields.vue'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

/** Stands in for the credentials search box, so a test can pick a credential. */
const SearchBarStub = defineComponent({
    name: 'ModSearchBar',
    props: { modelValue: { type: Array, required: true } },
    emits: ['update:modelValue', 'searchInputChange'],
    template: '<div data-testid="credentials-stub" />'
})

function mountFields(degrees: Degree[], storedPrimaryLicense: Degree | null) {
    return mount(ModProfessionalLicenseFields, {
        props: { degrees, storedPrimaryLicense },
        global: { plugins: [i18n], stubs: { ModSearchBar: SearchBarStub, ModTokenList: true } }
    })
}

function lastDegrees(wrapper: ReturnType<typeof mountFields>): Degree[] | undefined {
    return wrapper.emitted('update:degrees')?.at(-1)?.[0] as Degree[] | undefined
}

describe('ModProfessionalLicenseFields', () => {
    it('shows the stored primary license when the degrees list two', () => {
        const select = mountFields([Degree.Md, Degree.Do], Degree.Md)
            .get<HTMLSelectElement>('[data-testid="mod-healthcare-professional-primary-license"]')

        expect(select.element.value).toBe(Degree.Md)
    })

    it('keeps every clinical license when only a credential is added', async () => {
        const wrapper = mountFields([Degree.Md, Degree.Do], Degree.Md)

        wrapper.findComponent(SearchBarStub).vm.$emit('update:modelValue', [Degree.Mph])
        await wrapper.vm.$nextTick()

        expect(lastDegrees(wrapper)).toEqual([Degree.Md, Degree.Do, Degree.Mph])
    })

    it('keeps only the picked clinical license once a primary is chosen', async () => {
        const wrapper = mountFields([Degree.Md, Degree.Do, Degree.PhD], Degree.Md)

        await wrapper.get('[data-testid="mod-healthcare-professional-primary-license"]').setValue(Degree.Do)

        expect(lastDegrees(wrapper)).toEqual([Degree.Do, Degree.PhD])
    })
})
