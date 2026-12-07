import { mount, flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18n } from 'vue-i18n'
import ModCitySuggest from '~/components/moderation-panel/ModCitySuggest.vue'
import type { CitySuggestion } from '~/utils/citySuggestions'

const suggestions: CitySuggestion[] = [
    { placeId: 'ChIJFakeUnmapped', label: 'Somewhere, Japan', city: null },
    {
        placeId: 'ChIJFakeMinato',
        label: 'Minato City, Tokyo, Japan',
        city: {
            id: 'city-minato',
            nameEn: 'Minato',
            nameJa: '港区',
            slug: 'minato',
            prefectureEn: 'Tokyo',
            prefectureJa: '東京都'
        }
    }
]

const i18n = createI18n({ legacy: false, locale: 'en-US', missingWarn: false, fallbackWarn: false })

vi.mock('~/utils/citySuggestions', () => ({
    fetchCitySuggestions: vi.fn(() => Promise.resolve(suggestions)),
    recordCityPlaceId: vi.fn(() => Promise.resolve())
}))

async function mountWithSuggestions() {
    const wrapper = mount(ModCitySuggest, { props: { id: 'city-suggest' }, global: { plugins: [i18n] } })
    await wrapper.get('input').setValue('mina')
    await wrapper.get('input').trigger('input')
    vi.advanceTimersByTime(300)
    await flushPromises()
    return wrapper
}

describe('ModCitySuggest', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('leaves the current city alone when the pick is not one of our cities', async () => {
        const wrapper = await mountWithSuggestions()

        await wrapper.findAll('li button')[0]?.trigger('click')
        await flushPromises()

        expect(wrapper.emitted('select')).toBeUndefined()
        expect(wrapper.text()).toContain('modFacilitySection.citySuggestionUnmapped')
    })

    it('emits the city when the pick maps to one of our cities', async () => {
        const wrapper = await mountWithSuggestions()

        await wrapper.findAll('li button')[1]?.trigger('click')
        await flushPromises()

        expect(wrapper.emitted('select')?.[0]?.[0]).toMatchObject({ id: 'city-minato', placeId: 'ChIJFakeMinato' })
    })
})
