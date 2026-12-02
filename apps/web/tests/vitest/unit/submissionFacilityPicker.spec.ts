import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import enUS from '~/i18n/locales/en.json'
import type { ExistingFacilityMatch } from '~/utils/existingFacility'
import SubmissionFacilityPicker from '~/components/submission/SubmissionFacilityPicker.vue'

const searchDirectoryFacilities = vi.fn<(text: string) => Promise<ExistingFacilityMatch[]>>()

vi.mock('~/utils/existingFacility', () => ({
    searchDirectoryFacilities: (text: string) => searchDirectoryFacilities(text)
}))

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

const sakuraClinic: ExistingFacilityMatch = {
    id: '00000000-0000-4000-8000-000000000001',
    nameEn: 'Sakura Clinic',
    nameJa: 'さくらクリニック',
    prefectureEn: 'Tokyo',
    cityEn: 'Minato',
    googleMapsUrl: '',
    mapLatitude: null,
    mapLongitude: null
}

/** Mounts the picker with both v-models wired back into its props, like a parent would. */
function mountPicker(selected: ExistingFacilityMatch | null = null) {
    const wrapper: VueWrapper = mount(SubmissionFacilityPicker, {
        props: {
            selected: selected,
            name: '',
            'onUpdate:selected': (value: ExistingFacilityMatch | null) => wrapper.setProps({ selected: value }),
            'onUpdate:name': (value: string) => wrapper.setProps({ name: value })
        },
        global: { plugins: [i18n] }
    })
    return wrapper
}

describe('SubmissionFacilityPicker', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        searchDirectoryFacilities.mockReset()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('suggests directory facilities and picks one', async () => {
        searchDirectoryFacilities.mockResolvedValue([sakuraClinic])
        const wrapper = mountPicker()

        await wrapper.get('[data-testid="submit-input-facility"]').setValue('Sakura')
        await vi.runAllTimersAsync()
        await flushPromises()

        expect(searchDirectoryFacilities).toHaveBeenCalledWith('Sakura')
        await wrapper.get(`[data-testid="submit-facility-option-${sakuraClinic.id}"]`).trigger('click')

        expect(wrapper.emitted('update:selected')?.[0]).toEqual([sakuraClinic])
    })

    it('keeps the typed name when nothing matches', async () => {
        searchDirectoryFacilities.mockResolvedValue([])
        const wrapper = mountPicker()

        await wrapper.get('[data-testid="submit-input-facility"]').setValue('Hoshi Hospital')
        await vi.runAllTimersAsync()
        await flushPromises()

        expect(wrapper.find('[data-testid="submit-facility-no-match"]').exists()).toBe(true)
        expect(wrapper.emitted('update:name')?.at(-1)).toEqual(['Hoshi Hospital'])
        expect(wrapper.emitted('update:selected')).toBeUndefined()
    })

    it('does not search for a single character', async () => {
        const wrapper = mountPicker()

        await wrapper.get('[data-testid="submit-input-facility"]').setValue('S')
        await vi.runAllTimersAsync()

        expect(searchDirectoryFacilities).not.toHaveBeenCalled()
    })

    it('lets the visitor change a picked facility', async () => {
        const wrapper = mountPicker(sakuraClinic)

        expect(wrapper.get('[data-testid="submit-facility-selected"]').text()).toContain('Sakura Clinic')
        await wrapper.get('[data-testid="submit-facility-clear"]').trigger('click')

        expect(wrapper.emitted('update:selected')?.[0]).toEqual([null])
    })
})
