import { registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import type { Submission } from '@findadoc/graphql'
import { createI18n } from 'vue-i18n'
import enUS from '~/i18n/locales/en.json'
import jaJP from '~/i18n/locales/ja.json'
import SubmissionForm from '~/components/submission/SubmissionForm.vue'
import { useSubmissionStore } from '~/stores/submissionStore'

const fetchMapsPlaceDetails = vi.fn()

vi.mock('@findadoc/web-base/utils/mapsPlaceDetails', () => ({
    fetchMapsPlaceDetails: (...args: unknown[]) => fetchMapsPlaceDetails(...args)
}))
vi.mock('@findadoc/web-base/utils/existingFacility', () => ({
    fetchFacilityMatchingMapsUrl: vi.fn(async () => null)
}))
vi.mock('~/composables/useUmamiTracking', () => ({
    useUmami: () => ({ track: vi.fn() })
}))
vi.mock('@findadoc/web-base/composables/useAppToast', () => ({
    useAppToast: () => ({ success: vi.fn(), error: vi.fn() })
}))

const PickerStub = defineComponent({
    name: 'SubmissionFacilityPicker',
    props: { selected: { type: Object, default: null }, invalid: Boolean, errorId: { type: String, default: '' } },
    template: '<input data-testid="submit-input-facility" :aria-invalid="invalid ? \'true\' : undefined">'
})

function mountForm(locale: 'en-US' | 'ja-JP' = 'en-US'): VueWrapper {
    const i18n = createI18n({
        legacy: false,
        locale,
        messages: { 'en-US': enUS, 'ja-JP': jaJP },
        missingWarn: false,
        fallbackWarn: false
    })
    return mount(SubmissionForm, {
        global: { plugins: [i18n], stubs: { SubmissionFacilityPicker: PickerStub, ExistingFacilityNotice: true } },
        attachTo: document.body
    })
}

function optionLabels(wrapper: VueWrapper): string[] {
    return wrapper.findAll('[data-testid="submit-add-language"] option').slice(1).map(option => option.text())
}

describe('SubmissionForm', () => {
    let wrapper: VueWrapper | undefined
    // The static site has no server routes. A call here would 404 in production.
    const siteRoute = vi.fn(() => ({}))
    registerEndpoint('/api/maps-preview', siteRoute)

    beforeEach(() => {
        setActivePinia(createPinia())
        fetchMapsPlaceDetails.mockReset()
        fetchMapsPlaceDetails.mockResolvedValue(null)
        siteRoute.mockClear()
    })

    afterEach(() => {
        wrapper?.unmount()
        wrapper = undefined
        vi.useRealTimers()
        vi.unstubAllGlobals()
    })

    it('names languages in Japanese on a Japanese page, with no English country', () => {
        wrapper = mountForm('ja-JP')
        const labels = optionLabels(wrapper)

        expect(wrapper.get('[data-testid="submit-language-ja"]').text()).toBe('日本語')
        expect(labels).toContain('英語')
        expect(labels).toContain('アラビア語')
        expect(labels.some(label => /[A-Za-z]/.test(label))).toBe(false)
    })

    it('names languages in English on an English page, sorted, and tells Chinese variants apart', () => {
        wrapper = mountForm('en-US')
        const labels = optionLabels(wrapper)

        expect(wrapper.get('[data-testid="submit-language-ja"]').text()).toBe('Japanese')
        expect(labels).toContain('Arabic')
        expect(labels).not.toContain('Akan (Ghana)')
        expect(labels).toEqual([...labels].sort((left, right) => left.localeCompare(right, 'en-US')))
        expect(new Set(labels).size).toBe(labels.length)
    })

    it('shows the name error at the field for a digit or a symbol', async () => {
        wrapper = mountForm()
        await wrapper.get('[data-testid="submit-input-lastname"]').setValue('Tanaka3')
        await wrapper.get('[data-testid="submit-input-lastname"]').trigger('blur')
        await flushPromises()

        const input = wrapper.get('[data-testid="submit-input-lastname"]')
        expect(wrapper.find('#submit-lastname-error').exists()).toBe(true)
        expect(input.attributes('aria-invalid')).toBe('true')
        expect(input.attributes('aria-describedby')).toBe('submit-lastname-error')
    })

    it('moves focus to the first field to fix after a refused submit, and announces each error once', async () => {
        wrapper = mountForm()
        await wrapper.get('[data-testid="submit-form"]').trigger('submit')
        await flushPromises()

        expect(document.activeElement).toBe(wrapper.get('[data-testid="submit-input-facility"]').element)
        for (const id of ['#submit-lastname-error', '#submit-firstname-error', '#submit-languages-error']) {
            expect(wrapper.get(id).attributes('role')).toBeUndefined()
        }
        // Focus reads the error through aria-describedby; a live region would read it a second time.
        expect(wrapper.findAll('[role="alert"], [aria-live="assertive"]')).toHaveLength(0)
    })

    it('previews the name in the order it is sent', async () => {
        wrapper = mountForm('ja-JP')
        await wrapper.get('[data-testid="submit-input-googlemaps"]')
            .setValue('https://www.google.com/maps/place/Hoshi+Hospital/@35.66,139.70,17z')
        await wrapper.get('[data-testid="submit-input-lastname"]').setValue('Tanaka')
        await wrapper.get('[data-testid="submit-input-firstname"]').setValue('Taro')

        const preview = wrapper.get('[data-testid="submit-preview"]').text()
        expect(preview).toContain('Taro Tanaka')
        expect(preview).not.toContain('Tanaka Taro')
    })

    it('sends the trimmed name, family name first on a Japanese page', async () => {
        vi.useFakeTimers()
        wrapper = mountForm('ja-JP')
        const store = useSubmissionStore()
        const create = vi.spyOn(store, 'createNewSubmission')
            .mockResolvedValue({ data: { id: 'submission-1' } as Submission, hasErrors: false, errors: [] })

        await wrapper.get('[data-testid="submit-input-googlemaps"]')
            .setValue('https://www.google.com/maps/place/Hoshi+Hospital/@35.66,139.70,17z')
        await wrapper.get('[data-testid="submit-input-lastname"]').setValue(' 田中 ')
        await wrapper.get('[data-testid="submit-input-firstname"]').setValue('太郎 ')
        await wrapper.get('[data-testid="submit-add-language"]').setValue('en_US')
        // Submit waits for the Maps link's existing-clinic check.
        await vi.runAllTimersAsync()
        await wrapper.get('[data-testid="submit-form"]').trigger('submit')
        await flushPromises()

        expect(create).toHaveBeenCalledOnce()
        expect(create.mock.calls[0]?.[0].input.healthcareProfessionalName).toBe('田中 太郎')
    })

    it('reads a short Maps link through the API, with no request to a site route', async () => {
        vi.useFakeTimers()
        wrapper = mountForm()

        await wrapper.get('[data-testid="submit-input-googlemaps"]').setValue('https://maps.app.goo.gl/abcd1234XYZ')
        await vi.runAllTimersAsync()
        await flushPromises()

        expect(fetchMapsPlaceDetails).toHaveBeenCalledWith('https://maps.app.goo.gl/abcd1234XYZ', 'en')
        expect(siteRoute).not.toHaveBeenCalled()
    })
})
