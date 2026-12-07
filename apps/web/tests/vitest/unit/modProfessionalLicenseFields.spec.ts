import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { Degree } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'
import ModProfessionalLicenseFields from '~/components/moderation-panel/ModProfessionalLicenseFields.vue'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

/** Stands in for the credentials search box, so a test can pick a credential. */
const SearchBarStub = defineComponent({
    name: 'ModSearchBar',
    props: {
        modelValue: { type: Array, required: true },
        fieldsToDisplayCallback: { type: Function, required: true }
    },
    emits: ['update:modelValue', 'searchInputChange'],
    template: '<div data-testid="credentials-stub" />'
})

/** Stands in for the chips, so a test can press a chip's × button. */
const TokenListStub = defineComponent({
    name: 'ModTokenList',
    props: { labels: { type: Array, required: true }, removable: Boolean },
    emits: ['remove'],
    template: '<div />'
})

function mountFields(degrees: Degree[], storedPrimaryLicense: Degree | null) {
    return mount(ModProfessionalLicenseFields, {
        props: { degrees, storedPrimaryLicense },
        global: { plugins: [i18n], stubs: { ModSearchBar: SearchBarStub, ModTokenList: TokenListStub } }
    })
}

function credentialChips(wrapper: ReturnType<typeof mountFields>) {
    const chips = wrapper.findAllComponents(TokenListStub).find(list => list.props('removable') === true)
    if (chips === undefined) {
        throw new Error('expected removable credential chips')
    }
    return chips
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

    it('names each primary license in words, not only its code', () => {
        const options = mountFields([], null)
            .findAll('[data-testid="mod-healthcare-professional-primary-license"] option')
            .map(option => option.text())

        expect(options).toContain('Doctor of Medicine (MD)')
        expect(options).toContain('Doctor of Dental Surgery (DDS)')
    })

    it('shows the chosen license and credentials in words', () => {
        const wrapper = mountFields([Degree.Md, Degree.Mph], Degree.Md)
        const labels = wrapper.findAllComponents(TokenListStub).map(list => list.props('labels'))

        expect(labels).toEqual([['Doctor of Medicine (MD)'], ['Master of Public Health (MPH)']])
    })

    it('labels credentials in words and finds them by name or code', async () => {
        const wrapper = mountFields([Degree.Md], Degree.Md)
        const bar = wrapper.findComponent(SearchBarStub)
        const label = bar.props('fieldsToDisplayCallback') as (degree: Degree) => string[]

        expect(label(Degree.Mph)).toEqual(['Master of Public Health (MPH)'])

        const filtered = ref<Degree[]>([])
        bar.vm.$emit('searchInputChange', filtered, 'public health')
        await wrapper.vm.$nextTick()
        expect(filtered.value).toEqual([Degree.Mph])

        bar.vm.$emit('searchInputChange', filtered, 'phd')
        await wrapper.vm.$nextTick()
        expect(filtered.value).toEqual([Degree.PhD])
    })

    it('removes a credential with its chip button and keeps the license', async () => {
        const wrapper = mountFields([Degree.Md, Degree.Mph, Degree.PhD], Degree.Md)

        credentialChips(wrapper).vm.$emit('remove', 0)
        await wrapper.vm.$nextTick()

        expect(lastDegrees(wrapper)).toEqual([Degree.Md, Degree.PhD])
    })
})
