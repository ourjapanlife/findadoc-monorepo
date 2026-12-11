import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SearchCareSearch from '~/components/search/SearchCareSearch.vue'
import type { CareSearchChoices } from '~/utils/careSearch'
import { INOCHI_NO_DENWA, TELL_LIFELINE } from '~/utils/crisisLines'
import { SEARCH_DEBOUNCE_MS } from '~/utils/searchDelay'

const i18n = createI18n({ legacy: false, locale: 'en-US', missingWarn: false, fallbackWarn: false, messages: { 'en-US': {} } })

const CHOICES: CareSearchChoices = { areas: [], specialties: [], services: [], symptomLabel: key => key }

async function typeInBox(text: string) {
    const wrapper = mount(SearchCareSearch, {
        props: { choices: CHOICES, facilities: [], directoryLoading: false, testIdPrefix: 'search' },
        global: { plugins: [i18n] },
        attachTo: document.body
    })
    const input = wrapper.find('[data-testid="search-care-text"]')
    await input.trigger('focus')
    await input.setValue(text)
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
    return wrapper
}

describe('SearchCareSearch crisis notice', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
        document.body.innerHTML = ''
    })

    it('names TELL Lifeline by phone and by its own page, opened safely in a new tab', async () => {
        const wrapper = await typeInBox('I want to die')
        expect(wrapper.find('[data-testid="search-care-crisis"]').isVisible()).toBe(true)
        expect(wrapper.find('[data-testid="search-care-crisis-call"]').attributes('href')).toBe(TELL_LIFELINE.tel)
        const chat = wrapper.find('[data-testid="search-care-crisis-chat"]')
        expect(chat.attributes('href')).toBe(TELL_LIFELINE.url)
        expect(chat.attributes('target')).toBe('_blank')
        expect(chat.attributes('rel')).toBe('noopener noreferrer')
        expect(wrapper.find('[data-testid="search-care-no-match"]').exists()).toBe(false)
    })

    it('names Inochi no Denwa by phone only, with no link to its site', async () => {
        const wrapper = await typeInBox('死にたい')
        const call = wrapper.find('[data-testid="search-care-crisis-call-inochi"]')
        expect(call.attributes('href')).toBe(INOCHI_NO_DENWA.tel)
        const links = wrapper.find('[data-testid="search-care-crisis"]').findAll('a').map(link => link.attributes('href'))
        expect(links).toEqual([TELL_LIFELINE.tel, TELL_LIFELINE.url, INOCHI_NO_DENWA.tel])
    })

    it('keeps the notice open while focus moves to its links, and closes it when focus leaves', async () => {
        const wrapper = await typeInBox('suicide')
        const call = wrapper.find('[data-testid="search-care-crisis-call"]')
        await wrapper.find('[data-testid="search-care-text"]').trigger('focusout', { relatedTarget: call.element })
        expect(wrapper.find('[data-testid="search-care-crisis"]').isVisible()).toBe(true)

        await call.trigger('focusout', { relatedTarget: null })
        expect(wrapper.find('[data-testid="search-care-crisis"]').isVisible()).toBe(false)
    })

    it('shows no crisis notice for other symptoms', async () => {
        const wrapper = await typeInBox('fever')
        expect(wrapper.find('[data-testid="search-care-crisis"]').exists()).toBe(false)
    })
})
