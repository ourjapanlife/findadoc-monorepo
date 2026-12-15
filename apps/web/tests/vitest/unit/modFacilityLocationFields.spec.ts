import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import type { CityOption } from '@findadoc/web-base/utils/cityOptions'

const minato: CityOption = { id: 'minato', nameEn: 'Minato', nameJa: '港区', slug: 'minato', prefectureEn: 'Tokyo' }

vi.mock('@findadoc/web-base/utils/cityOptions', async importOriginal => ({
    ...await importOriginal<typeof import('@findadoc/web-base/utils/cityOptions')>(),
    fetchCities: vi.fn(async () => [minato])
}))

const { default: ModCityPicker } = await import('~/components/moderation-panel/ModCityPicker.vue')
const { default: ModPrefectureSelect } = await import('~/components/moderation-panel/ModPrefectureSelect.vue')

const i18n = createI18n({ legacy: false, locale: 'en-US', missingWarn: false, fallbackWarn: false })

afterEach(() => {
    document.body.innerHTML = ''
})

describe('ModCityPicker', () => {
    it('offers to clear a picked city even when a city is required', async () => {
        const wrapper = mount(ModCityPicker, {
            props: { id: 'city', label: 'City', prefectureEn: 'Tokyo', cityId: 'minato', testId: 'city', required: true },
            global: { plugins: [i18n] }
        })
        await flushPromises()

        const clear = wrapper.get('[data-testid="city-clear"]')
        await clear.trigger('click')

        expect(wrapper.emitted('select')).toEqual([[null]])
    })

    it('has nothing to clear while no city is picked', async () => {
        const wrapper = mount(ModCityPicker, {
            props: { id: 'city', label: 'City', prefectureEn: 'Tokyo', cityId: '', testId: 'city', required: true },
            global: { plugins: [i18n] }
        })
        await flushPromises()

        expect(wrapper.find('[data-testid="city-clear"]').exists()).toBe(false)
    })
})

describe('ModPrefectureSelect', () => {
    it('selects nothing for a saved pair that disagrees, so picking the shown prefecture is a change', async () => {
        const wrapper = mount(ModPrefectureSelect, {
            props: { id: 'prefecture', prefectureEn: 'Tokyo', prefectureJa: '大阪府' },
            global: { plugins: [i18n] },
            attachTo: document.body
        })
        const select = wrapper.get('select').element

        expect(select.value).toBe('')

        await wrapper.get('select').setValue('Tokyo')

        expect(wrapper.emitted('change')).toEqual([[{ prefectureEn: 'Tokyo', prefectureJa: '東京都' }]])
    })

    it('selects a saved pair that agrees', () => {
        const wrapper = mount(ModPrefectureSelect, {
            props: { id: 'prefecture', prefectureEn: 'Tokyo', prefectureJa: '東京都' },
            global: { plugins: [i18n] }
        })

        expect(wrapper.get('select').element.value).toBe('Tokyo')
    })
})
