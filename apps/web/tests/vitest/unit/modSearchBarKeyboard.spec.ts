/// <reference types="vitest/globals" />
import { defineComponent, isRef, ref, type Ref } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { expect } from 'chai'
import { createI18n } from 'vue-i18n'
import enUS from '~/i18n/locales/en.json'
import ModSearchBar from '~/components/moderation-panel/ModSearchBar.vue'
import ModInputField from '~/components/moderation-panel/ModInputField.vue'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })
const LANGUAGES = ['en_US', 'ja_JP', 'fr_FR']

function mountLanguagePicker(options: { searchFailed?: boolean, searching?: boolean, onParentEscape?: () => void } = {}) {
    const selected = ref<string[]>([])
    const Host = defineComponent({
        components: { ModSearchBar },
        setup() {
            return {
                selected,
                languages: LANGUAGES,
                searchFailed: options.searchFailed ?? false,
                searching: options.searching ?? false,
                display: (code: string) => [code],
                // Stands in for a dialog that closes on Escape
                onParentKeydown: (event: KeyboardEvent) => {
                    if (event.key === 'Escape') {
                        options.onParentEscape?.()
                    }
                }
            }
        },
        template: `
            <div @keydown="onParentKeydown">
                <label for="locales">Spoken languages</label>
                <ModSearchBar
                    v-model="selected"
                    input-id="locales"
                    place-holder-text="Search languages"
                    no-match-text="None"
                    :search-failed="searchFailed"
                    :searching="searching"
                    :fields-to-display-callback="display"
                    :default-suggestions="languages"
                />
            </div>
        `
    })
    const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })
    return { wrapper, selected }
}

function visibleOptions() {
    return document.body.querySelectorAll('[data-testid="mod-search-bar-search-result"]')
}

describe('moderation search picker keyboard use', () => {
    beforeAll(() => {
        // jsdom has no layout, so it has no scrollIntoView for the highlighted option
        Element.prototype.scrollIntoView = vi.fn()
    })

    afterEach(() => {
        document.body.innerHTML = ''
    })

    it('is named by its field label and announces itself as a combobox', () => {
        const { wrapper } = mountLanguagePicker()
        const input = wrapper.get('input')

        expect(input.attributes('id')).to.equal('locales')
        expect(input.attributes('role')).to.equal('combobox')
        expect(input.attributes('aria-expanded')).to.equal('false')
        wrapper.unmount()
    })

    it('has one tab stop: the search icon is not tabbable and options never take focus', async () => {
        const { wrapper } = mountLanguagePicker()

        expect(wrapper.get('button').attributes('tabindex')).to.equal('-1')

        await wrapper.get('input').trigger('focus')
        const options = [...document.body.querySelectorAll('[data-testid="mod-search-bar-search-result"]')]

        expect(options).to.have.length(LANGUAGES.length)
        for (const option of options) {
            expect(option.getAttribute('role')).to.equal('option')
            expect(option.hasAttribute('tabindex')).to.equal(false)
        }
        wrapper.unmount()
    })

    it('picks a language with the arrow keys and Enter, and marks the highlighted option', async () => {
        const { wrapper, selected } = mountLanguagePicker()
        const input = wrapper.get('input')

        await input.trigger('focus')
        expect(input.attributes('aria-expanded')).to.equal('true')

        await input.trigger('keydown', { key: 'ArrowDown' })
        const activeId = input.attributes('aria-activedescendant')
        const active = activeId === undefined ? null : document.getElementById(activeId)
        expect(active?.textContent).to.include('ja_JP')

        await input.trigger('keydown', { key: 'Enter' })
        await flushPromises()

        expect(selected.value).to.deep.equal(['ja_JP'])
        expect(active?.getAttribute('aria-selected')).to.equal('true')
        wrapper.unmount()
    })

    it('moves the highlight back to a real row when a search reply has fewer results', async () => {
        const handedOver: Ref<string[]>[] = []
        const Host = defineComponent({
            components: { ModSearchBar },
            setup() {
                return {
                    selected: ref<string[]>([]),
                    languages: LANGUAGES,
                    display: (code: string) => [code],
                    keepResults: (filtered: Ref<string[]>) => {
                        handedOver.push(filtered)
                    }
                }
            },
            template: `
                <ModSearchBar
                    v-model="selected"
                    place-holder-text="Search"
                    no-match-text="None"
                    :fields-to-display-callback="display"
                    :default-suggestions="languages"
                    @search-input-change="keepResults"
                />
            `
        })
        const wrapper = mount(Host, { attachTo: document.body, global: { plugins: [i18n] } })
        const input = wrapper.get('input')

        await input.trigger('focus')
        await input.trigger('keydown', { key: 'ArrowDown' })
        await input.trigger('keydown', { key: 'ArrowDown' })
        const results = handedOver.at(-1)
        if (results === undefined) {
            throw new Error('expected the search bar to hand over its results')
        }
        // The late search reply has one row, and the highlight was on the third
        results.value = ['en_US']
        await flushPromises()

        const activeId = input.attributes('aria-activedescendant')
        const active = activeId === undefined ? null : document.getElementById(activeId)
        expect(active?.textContent).to.include('en_US')
        wrapper.unmount()
    })

    it('closes the list on Escape without closing the dialog around it', async () => {
        let parentEscapes = 0
        const { wrapper } = mountLanguagePicker({ onParentEscape: () => { parentEscapes += 1 } })
        const input = wrapper.get('input')

        await input.trigger('focus')
        await input.trigger('keydown', { key: 'Escape' })

        expect(input.attributes('aria-expanded')).to.equal('false')
        expect(visibleOptions()).to.have.length(0)
        expect(parentEscapes).to.equal(0)

        // With the list already closed, the next Escape belongs to the page.
        await input.trigger('keydown', { key: 'Escape' })
        expect(parentEscapes).to.equal(1)
        wrapper.unmount()
    })

    it('does nothing on Enter after Escape', async () => {
        const { wrapper, selected } = mountLanguagePicker()
        const input = wrapper.get('input')

        await input.trigger('focus')
        await input.trigger('keydown', { key: 'Escape' })
        await input.trigger('keydown', { key: 'Enter' })

        expect(selected.value).to.deep.equal([])
        expect(input.attributes('aria-expanded')).to.equal('false')
        wrapper.unmount()
    })

    it('opens the list again on ArrowDown after Escape, without moving the highlight', async () => {
        const { wrapper } = mountLanguagePicker()
        const input = wrapper.get('input')

        await input.trigger('focus')
        await input.trigger('keydown', { key: 'Escape' })
        await input.trigger('keydown', { key: 'ArrowDown' })

        expect(input.attributes('aria-expanded')).to.equal('true')
        expect(visibleOptions()).to.have.length(LANGUAGES.length)
        const activeId = input.attributes('aria-activedescendant')
        const active = activeId === undefined ? null : document.getElementById(activeId)
        expect(active?.textContent).to.include('en_US')
        wrapper.unmount()
    })

    it('opens the list again when the moderator types after Escape', async () => {
        const { wrapper } = mountLanguagePicker()
        const input = wrapper.get('input')

        await input.trigger('focus')
        await input.trigger('keydown', { key: 'Escape' })
        await input.setValue('fr')

        expect(input.attributes('aria-expanded')).to.equal('true')
        wrapper.unmount()
    })

    it('announces the number of results in a polite live region', async () => {
        const { wrapper } = mountLanguagePicker()
        const status = wrapper.get('[data-testid="mod-search-bar-status"]')

        expect(status.attributes('aria-live')).to.equal('polite')
        expect(status.text()).to.equal('')

        await wrapper.get('input').trigger('focus')

        expect(status.text()).to.equal(`${LANGUAGES.length} results`)
        wrapper.unmount()
    })

    it('says it is searching while a search runs, even with earlier results listed', async () => {
        const { wrapper } = mountLanguagePicker({ searching: true })

        await wrapper.get('input').trigger('focus')

        expect(visibleOptions().length).to.equal(LANGUAGES.length)
        expect(wrapper.get('[data-testid="mod-search-bar-status"]').text()).to.equal('Searching…')
        wrapper.unmount()
    })

    it('says the search failed instead of "no match" when a search errors', async () => {
        const { wrapper } = mountLanguagePicker({ searchFailed: true })
        const input = wrapper.get('input')

        await input.trigger('focus')
        await input.setValue('zz')
        const handedOver = wrapper.findComponent(ModSearchBar).emitted('searchInputChange')?.at(-1)?.[0]
        if (!isRef(handedOver)) {
            throw new Error('expected the search bar to hand over its results')
        }
        handedOver.value = []
        await flushPromises()

        const failed = document.body.querySelector('[data-testid="mod-search-bar-search-failed"]')
        expect(failed?.textContent).to.include('Search failed. Try again.')
        expect(document.body.querySelector('[data-testid="mod-search-bar-search-no-match"]')).to.equal(null)
        expect(wrapper.get('[data-testid="mod-search-bar-status"]').text()).to.equal('Search failed. Try again.')
        wrapper.unmount()
    })
})

describe('moderation text field', () => {
    it('links its label to the input', () => {
        const wrapper = mount(ModInputField, {
            props: { label: 'Facility name', type: 'text', placeholder: '', required: true },
            global: { plugins: [i18n] }
        })
        const id = wrapper.get('input').attributes('id')

        expect(id).to.be.a('string').and.not.equal('')
        expect(wrapper.get('label').attributes('for')).to.equal(id)
    })
})
