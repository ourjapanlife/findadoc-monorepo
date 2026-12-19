import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LocaleSelector from '~/components/common/LocaleSelector.vue'
import { useLocaleStore } from '@findadoc/web-base/stores/localeStore'
import { isSelectBrowseKey } from '@findadoc/web-base/utils/selectKeyboard'

function key(value: string, modifiers: { altKey?: boolean, ctrlKey?: boolean, metaKey?: boolean } = {}) {
    return { key: value, altKey: false, ctrlKey: false, metaKey: false, ...modifiers }
}

describe('isSelectBrowseKey', () => {
    it('counts arrows, Home, End, Page keys, and type-ahead letters', () => {
        for (const value of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'j']) {
            expect(isSelectBrowseKey(key(value))).toBe(true)
        }
    })

    it('does not count Enter, Space, Tab, Alt+Arrow, or shortcuts', () => {
        expect(isSelectBrowseKey(key('Enter'))).toBe(false)
        expect(isSelectBrowseKey(key(' '))).toBe(false)
        expect(isSelectBrowseKey(key('Tab'))).toBe(false)
        expect(isSelectBrowseKey(key('ArrowDown', { altKey: true }))).toBe(false)
        expect(isSelectBrowseKey(key('c', { ctrlKey: true }))).toBe(false)
    })
})

describe('LocaleSelector', () => {
    // The selector records a chosen language in the store before it navigates.
    function chosenLocale(): string {
        return useLocaleStore().activeLocale.code
    }

    // A switch navigates to the new locale's path. Let that finish inside the test,
    // so it does not run after the test environment is gone.
    async function switchedTo(prefix: string) {
        const router = useRouter()
        await vi.waitFor(() => expect(router.currentRoute.value.path.startsWith(prefix)).toBe(true))
        await router.push('/')
    }

    afterEach(() => {
        document.body.innerHTML = ''
    })

    it('does not switch the language when an arrow key changes the option', async () => {
        const wrapper = await mountSuspended(LocaleSelector)
        const select = wrapper.get('select')

        await select.trigger('keydown', { key: 'ArrowDown' })
        select.element.value = 'ja_JP'
        await select.trigger('change')
        await flushPromises()

        expect(chosenLocale()).toBe('en_US')
    })

    it('puts the current language back when focus leaves without Enter', async () => {
        const wrapper = await mountSuspended(LocaleSelector)
        const select = wrapper.get('select')

        await select.trigger('keydown', { key: 'ArrowDown' })
        select.element.value = 'ja_JP'
        await select.trigger('change')
        await select.trigger('blur')

        expect(select.element.value).toBe('en_US')
        expect(chosenLocale()).toBe('en_US')
    })

    it('switches the language when the option the keys stopped on is then picked with the pointer', async () => {
        const wrapper = await mountSuspended(LocaleSelector)
        const select = wrapper.get('select')

        await select.trigger('keydown', { key: 'ArrowDown' })
        select.element.value = 'ja_JP'
        await select.trigger('change')
        await select.trigger('pointerdown')

        // Opening the list puts English back, so choosing Japanese is a change again.
        expect(select.element.value).toBe('en_US')
        // A click is not a key: let the arrow key's browsing flag clear first.
        await new Promise(resolve => setTimeout(resolve, 0))
        select.element.value = 'ja_JP'
        await select.trigger('change')
        await flushPromises()

        expect(chosenLocale()).toBe('ja_JP')
        await switchedTo('/ja-JP')
    })

    it('switches the language on Enter after an arrow key', async () => {
        const wrapper = await mountSuspended(LocaleSelector)
        const select = wrapper.get('select')

        await select.trigger('keydown', { key: 'ArrowDown' })
        select.element.value = 'ja_JP'
        await select.trigger('change')
        await select.trigger('keydown', { key: 'Enter' })
        await flushPromises()

        expect(chosenLocale()).toBe('ja_JP')
        await switchedTo('/ja-JP')
    })

    it('switches the language at once when an option is picked from the list', async () => {
        const wrapper = await mountSuspended(LocaleSelector)
        const select = wrapper.get('select')

        select.element.value = 'ja_JP'
        await select.trigger('change')
        await flushPromises()

        expect(chosenLocale()).toBe('ja_JP')
        await switchedTo('/ja-JP')
    })

    it('marks each language name with its own language, so a screen reader reads it right', async () => {
        const wrapper = await mountSuspended(LocaleSelector)

        expect(wrapper.get('[data-testid="locale-option-ja_JP"]').attributes('lang')).toBe('ja-JP')
        expect(wrapper.get('[data-testid="locale-option-ko_KR"]').attributes('lang')).toBe('ko-KR')
        expect(wrapper.get('[data-testid="locale-option-en_US"]').attributes('lang')).toBe('en-US')
    })
})
