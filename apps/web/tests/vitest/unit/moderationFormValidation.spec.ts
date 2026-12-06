import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { Degree } from '@findadoc/graphql'
import ModInputField from '~/components/moderation-panel/ModInputField.vue'
import ModFormErrorSummary from '~/components/moderation-panel/ModFormErrorSummary.vue'
import ModProfessionalLicenseFields from '~/components/moderation-panel/ModProfessionalLicenseFields.vue'
import ModCityPicker from '~/components/moderation-panel/ModCityPicker.vue'
import {
    MODERATION_FORM_SUMMARY_ID,
    provideModerationFormValidation,
    type ModerationFieldValidateOn,
    type ModerationFormContext
} from '~/composables/useModerationFormValidation'

const i18n = createI18n({ legacy: false, locale: 'en-US', missingWarn: false, fallbackWarn: false })

const isEmail = (value: string) => value.includes('@')

function mountForm(validateOn?: ModerationFieldValidateOn) {
    let form: ModerationFormContext | undefined
    const name = ref('')
    const email = ref('')
    const Host = defineComponent({
        setup() {
            form = provideModerationFormValidation()
            return () => h('form', [
                h(ModFormErrorSummary),
                h(ModInputField, {
                    label: 'Name',
                    required: true,
                    validateOn: validateOn,
                    invalidInputErrorMessage: 'Enter a name.',
                    modelValue: name.value,
                    'onUpdate:modelValue': (value: string | undefined) => {
                        name.value = value ?? ''
                    }
                }),
                h(ModInputField, {
                    label: 'Email',
                    required: false,
                    inputValidationCheck: isEmail,
                    invalidInputErrorMessage: 'Enter an email.',
                    modelValue: email.value,
                    'onUpdate:modelValue': (value: string | undefined) => {
                        email.value = value ?? ''
                    }
                })
            ])
        }
    })
    const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })
    if (!form) {
        throw new Error('form context was not provided')
    }
    const input = (index: number) => {
        const found = wrapper.findAll('input')[index]
        if (!found) {
            throw new Error(`input ${index} is missing`)
        }
        return found
    }
    return { wrapper, form, input }
}

describe('moderation form fields', () => {
    beforeEach(() => {
        // jsdom lays nothing out, so every field would count as hidden.
        vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
    })

    afterEach(() => {
        vi.restoreAllMocks()
        document.body.innerHTML = ''
    })

    it('labels each input and marks a required one without showing an error yet', () => {
        const { wrapper, input } = mountForm()
        const name = input(0)
        const email = input(1)

        expect(wrapper.find(`label[for="${name.attributes('id')}"]`).text()).toBe('Name')
        expect(name.attributes('aria-required')).toBe('true')
        expect(name.attributes('aria-invalid')).toBeUndefined()
        expect(email.attributes('aria-required')).toBeUndefined()
        expect(wrapper.text()).toContain('(modInputField.optional)')
    })

    it('shows the error after blur and ties it to the input', async () => {
        const { wrapper, input } = mountForm()
        const name = input(0)

        await name.trigger('blur')

        expect(name.attributes('aria-invalid')).toBe('true')
        const errorId = name.attributes('aria-describedby')
        expect(wrapper.find(`[id="${errorId}"]`).text()).toBe('modInputField.required')
    })

    it('leaves an empty optional field valid and checks it once it has a value', async () => {
        const { input } = mountForm()
        const email = input(1)

        await email.trigger('blur')
        expect(email.attributes('aria-invalid')).toBeUndefined()

        await email.setValue('not-an-email')
        expect(email.attributes('aria-invalid')).toBe('true')
    })

    it('waits for blur before re-checking a blur field', async () => {
        const { input } = mountForm('blur')
        const name = input(0)

        await name.trigger('blur')
        await name.setValue('Sato')
        expect(name.attributes('aria-invalid')).toBe('true')

        await name.trigger('blur')
        expect(name.attributes('aria-invalid')).toBeUndefined()
    })

    it('after a failed submit lists every invalid field and focuses the first', async () => {
        const { wrapper, form, input } = mountForm()
        await input(1).setValue('not-an-email')

        await form.showErrors()
        await nextTick()

        const links = wrapper.findAll('[data-testid="mod-form-error-summary-link"]')
        expect(links.map(link => link.text())).toEqual(['Name', 'Email'])
        expect(document.activeElement).toBe(input(0).element)
        expect(input(0).attributes('aria-invalid')).toBe('true')
    })

    it('keeps the field message for a filled value that fails its check', async () => {
        const { wrapper, input } = mountForm()
        const email = input(1)

        await email.setValue('not-an-email')
        await email.trigger('blur')

        expect(wrapper.find(`[id="${email.attributes('aria-describedby')}"]`).text()).toBe('Enter an email.')
    })

    it('takes a fixed field off the summary', async () => {
        const { wrapper, form, input } = mountForm()

        await form.showErrors()
        await input(0).setValue('Sato')

        expect(wrapper.find('[data-testid="mod-form-error-summary-link"]').exists()).toBe(false)
        expect(input(0).element.value).toBe('Sato')
    })

    it('asks for a primary license when the only degree is a credential such as PhD', async () => {
        let form: ModerationFormContext | undefined
        const Host = defineComponent({
            setup() {
                form = provideModerationFormValidation()
                return () => h(ModProfessionalLicenseFields, { degrees: [Degree.PhD] })
            }
        })
        const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })

        await form?.showErrors()
        await nextTick()

        const select = wrapper.get('select#primary-license')
        expect(select.attributes('aria-invalid')).toBe('true')
        expect(wrapper.find(`[id="${select.attributes('aria-describedby')}"]`).text()).toBe('modInputField.chooseOne')
    })

    it('focuses the summary when the only field to fix is disabled, such as a city list still loading', async () => {
        let form: ModerationFormContext | undefined
        const Host = defineComponent({
            setup() {
                form = provideModerationFormValidation()
                return () => h('form', [
                    h(ModFormErrorSummary),
                    // No prefecture yet, so the city select is disabled.
                    h(ModCityPicker, { id: 'city', label: 'City', prefectureEn: '', cityId: '', required: true })
                ])
            }
        })
        const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })

        await form?.showErrors()
        await nextTick()

        expect(wrapper.get('select#city').attributes('disabled')).toBeDefined()
        expect(document.activeElement?.id).toBe(MODERATION_FORM_SUMMARY_ID)

        await wrapper.get('[data-testid="mod-form-error-summary-link"]').trigger('click')
        expect(document.activeElement?.id).toBe(MODERATION_FORM_SUMMARY_ID)
    })

    it('checks the value a blur normalized, not the one typed', async () => {
        const phone = ref('')
        const Host = defineComponent({
            setup() {
                provideModerationFormValidation()
                return () => h(ModInputField, {
                    label: 'Phone',
                    required: true,
                    validateOn: 'blur',
                    inputValidationCheck: (value: string) => !value.includes('-'),
                    invalidInputErrorMessage: 'Enter a phone.',
                    normalizeOnBlur: (value: string) => value.replaceAll('-', ''),
                    modelValue: phone.value,
                    'onUpdate:modelValue': (value: string | undefined) => {
                        phone.value = value ?? ''
                    }
                })
            }
        })
        const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })
        const input = wrapper.get('input')

        await input.setValue('090-1234-5678')
        await input.trigger('blur')
        await flushPromises()

        expect(phone.value).toBe('09012345678')
        expect(input.element.value).toBe('09012345678')
        expect(input.attributes('aria-invalid')).toBeUndefined()
    })
})
