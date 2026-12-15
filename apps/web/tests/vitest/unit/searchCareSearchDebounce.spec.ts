import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SearchCareSearch from '~/components/search/SearchCareSearch.vue'
import type { CareSearchChoices } from '~/utils/careSearch'
import { SEARCH_DEBOUNCE_MS } from '@findadoc/web-base/utils/searchDelay'

const i18n = createI18n({ legacy: false, locale: 'en-US', missingWarn: false, fallbackWarn: false, messages: { 'en-US': {} } })

const CHOICES: CareSearchChoices = { areas: [], specialties: [], services: [], symptomLabel: key => key }

function mountBox() {
    return mount(SearchCareSearch, {
        props: { choices: CHOICES, facilities: [], directoryLoading: false, testIdPrefix: 'search' },
        global: { plugins: [i18n] }
    })
}

describe('SearchCareSearch while typing', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('says "no match" only once typing has paused', async () => {
        const wrapper = mountBox()
        const input = wrapper.find('[data-testid="search-care-text"]')

        await input.setValue('zqx')
        expect(wrapper.find('[data-testid="search-care-no-match"]').exists()).toBe(false)

        await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
        expect(wrapper.find('[data-testid="search-care-no-match"]').exists()).toBe(true)
    })

    it('hides an old "no match" as soon as the text changes again', async () => {
        const wrapper = mountBox()
        const input = wrapper.find('[data-testid="search-care-text"]')
        await input.setValue('zqx')
        await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)

        await input.setValue('zqxw')
        expect(wrapper.find('[data-testid="search-care-no-match"]').exists()).toBe(false)
    })
})
