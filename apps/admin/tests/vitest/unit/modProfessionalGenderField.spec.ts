import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { Gender } from '@findadoc/graphql'
import enUS from '~/i18n/locales/en.json'
import ModProfessionalGenderField from '~/components/moderation/ModProfessionalGenderField.vue'
import { provideModerationFormEditing } from '~/composables/useModerationFormMode'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

describe('moderation gender selector (#224)', () => {
    /** Mounts the field inside a parent that supplies the form's editing state, like a moderation form. */
    function mountField(editing: boolean) {
        const Form = defineComponent({
            components: { ModProfessionalGenderField },
            setup() {
                provideModerationFormEditing(editing)
                return { gender: ref(Gender.Unknown) }
            },
            template: '<ModProfessionalGenderField v-model="gender" />'
        })
        return mount(Form, { global: { plugins: [i18n] } })
    }

    it('offers the four answers as pills and picks one', async () => {
        const wrapper = mountField(true)
        const female = wrapper.get('[data-testid="mod-healthcare-professional-section-gender-female"]')

        expect(wrapper.findAll('input[type="radio"]')).toHaveLength(4)
        await female.setValue(true)

        const field = wrapper.findComponent(ModProfessionalGenderField)
        expect(field.emitted('update:modelValue')?.at(-1)).toEqual([Gender.Female])
    })

    it('cannot be changed while the form is in preview', () => {
        const wrapper = mountField(false)

        for (const input of wrapper.findAll('input[type="radio"]')) {
            expect(input.attributes('disabled')).toBeDefined()
        }
    })
})
