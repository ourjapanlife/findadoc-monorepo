import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { Degree } from '@findadoc/graphql'
import ModInputField from '~/components/moderation-panel/ModInputField.vue'
import ModFormErrorSummary from '~/components/moderation-panel/ModFormErrorSummary.vue'
import ModProfessionalLicenseFields from '~/components/moderation-panel/ModProfessionalLicenseFields.vue'
import ModCityPicker from '~/components/moderation-panel/ModCityPicker.vue'
import ModPrefectureSelect from '~/components/moderation-panel/ModPrefectureSelect.vue'
import { provideModerationFormEditing } from '~/composables/useModerationFormMode'
import { guardWithFieldErrors } from '~/composables/useModerationGuardFeedback'
import type { AppToast } from '@findadoc/web-base/composables/useAppToast'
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

    it('announces the summary once per failed submit, not on every keystroke', async () => {
        const { wrapper, form, input } = mountForm()
        const announcement = () => wrapper.get('[data-testid="mod-form-error-announcement"]')

        expect(announcement().attributes('role')).toBe('alert')
        expect(announcement().text()).toBe('')
        expect(wrapper.get('[data-testid="mod-form-error-summary"]').attributes('role')).toBeUndefined()

        await form.showErrors()
        await nextTick()
        const first = announcement().get('span').element
        expect(announcement().text()).toBe('modForm.errorSummaryHeading')

        await input(1).setValue('not-an-email')
        expect(announcement().get('span').element).toBe(first)

        await form.showErrors()
        await nextTick()
        expect(announcement().get('span').element).not.toBe(first)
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
                    // No prefecture yet, so the city field is disabled.
                    h(ModCityPicker, { id: 'city', label: 'City', prefectureEn: '', cityId: '', required: true })
                ])
            }
        })
        const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })

        await form?.showErrors()
        await nextTick()

        expect(wrapper.get('input#city').attributes('disabled')).toBeDefined()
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

    it('counts a field in a collapsed section and opens the section to focus it', async () => {
        // jsdom lays nothing out: a field inside a closed <details> has no box, the section itself has one.
        vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function(this: Element) {
            const collapsed = this.parentElement?.closest('details:not([open])')
            const hidden = this.closest('[style*="display: none"]')
            return (collapsed || hidden ? [] : [{}]) as unknown as DOMRectList
        })
        let form: ModerationFormContext | undefined
        const Host = defineComponent({
            setup() {
                form = provideModerationFormValidation()
                return () => h('form', [
                    h(ModFormErrorSummary),
                    h('details', [
                        h('summary', 'Contact'),
                        h(ModInputField, { label: 'Name', required: true, modelValue: '' }),
                        h('div', { style: 'display: none' }, [
                            h(ModInputField, { label: 'Hidden', required: true, modelValue: '' })
                        ])
                    ])
                ])
            }
        })
        const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })

        const shown = await form?.showErrors()
        await nextTick()

        expect(shown).toBe(true)
        const links = wrapper.findAll('[data-testid="mod-form-error-summary-link"]')
        expect(links.map(link => link.text())).toEqual(['Name'])
        expect(wrapper.get('details').element.open).toBe(true)
        expect(document.activeElement).toBe(wrapper.findAll('input')[0]?.element)
    })

    it('switches a form in preview to edit when a submit fails', async () => {
        let form: ModerationFormContext | undefined
        let editing: { value: boolean } | undefined
        // The page owns the form context; the submission or facility form below it owns the mode.
        const EditForm = defineComponent({
            setup() {
                editing = provideModerationFormEditing(false)
                return () => h(ModInputField, { label: 'Name', required: true, modelValue: '' })
            }
        })
        const Host = defineComponent({
            setup() {
                form = provideModerationFormValidation()
                return () => h(EditForm)
            }
        })
        mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })

        expect(editing?.value).toBe(false)
        expect(form?.editing.value).toBe(false)
        await form?.showErrors()

        expect(editing?.value).toBe(true)
        expect(form?.editing.value).toBe(true)
    })

    it('asks to choose a prefecture, and flags a saved English and Japanese pair that disagree', async () => {
        const prefecture = ref({ prefectureEn: '', prefectureJa: '' })
        let form: ModerationFormContext | undefined
        const Host = defineComponent({
            setup() {
                form = provideModerationFormValidation()
                return () => h(ModPrefectureSelect, { id: 'prefecture', ...prefecture.value })
            }
        })
        const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })
        const errorText = () => wrapper.get('[id="prefecture-error"]').text()

        await form?.showErrors()
        await nextTick()
        expect(errorText()).toBe('modInputField.chooseOne')

        prefecture.value = { prefectureEn: 'Tokyo', prefectureJa: '大阪府' }
        await nextTick()
        expect(errorText()).toBe('modFacilitySection.inputErrorMessagePrefectureMismatch')

        prefecture.value = { prefectureEn: 'Tokyo', prefectureJa: '東京都' }
        await nextTick()
        expect(wrapper.get('select').attributes('aria-invalid')).toBeUndefined()
    })
})

describe('guardWithFieldErrors', () => {
    const t = (key: string) => key

    function fakeToast() {
        const error = vi.fn()
        return { toast: { error } as unknown as AppToast, error }
    }

    function fakeForm(showsField: boolean) {
        return { showErrors: vi.fn(async () => showsField) } as unknown as ModerationFormContext
    }

    it('lets an action through without a toast when nothing blocks it', async () => {
        const { toast, error } = fakeToast()
        const form = fakeForm(true)

        expect(await guardWithFieldErrors(false, form, toast, t, 'modForm.blocked')).toBe(false)
        expect(form.showErrors).not.toHaveBeenCalled()
        expect(error).not.toHaveBeenCalled()
    })

    it('stops without a toast when a field on screen explains the block', async () => {
        const { toast, error } = fakeToast()

        expect(await guardWithFieldErrors(true, fakeForm(true), toast, t, 'modForm.blocked')).toBe(true)
        expect(error).not.toHaveBeenCalled()
    })

    it('toasts the reason when no field on screen explains the block', async () => {
        const { toast, error } = fakeToast()

        expect(await guardWithFieldErrors(true, fakeForm(false), toast, t, 'modForm.blocked')).toBe(true)
        expect(error).toHaveBeenCalledTimes(1)
    })
})
