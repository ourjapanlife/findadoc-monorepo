import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { Locale } from '@findadoc/graphql'
import { createI18n } from 'vue-i18n'
import enUS from '~/i18n/locales/en.json'
import ModTokenList from '~/components/moderation-panel/ModTokenList.vue'
import { withoutIndex } from '~/utils/moderationSearchUtils'
import { SPOKEN_LANGUAGE_CHOICES, spokenLanguageMatches } from '~/utils/spokenLanguagePicker'

const i18n = createI18n({ legacy: false, locale: 'en-US', messages: { 'en-US': enUS }, missingWarn: false })

function mountTokens(labels: string[], removable = false) {
    return mount(ModTokenList, {
        props: { labels, removable },
        global: { plugins: [i18n], stubs: { ChipTag: { props: ['label'], template: '<span>{{ label }}</span>' } } }
    })
}

describe('ModTokenList', () => {
    it('says "None selected" when nothing is chosen', () => {
        const wrapper = mountTokens([])

        expect(wrapper.get('[data-testid="mod-token-list-empty"]').text()).toBe('None selected')
        expect(wrapper.find('[data-testid="mod-token"]').exists()).toBe(false)
    })

    it('gives each chip a named remove button that reports its index', async () => {
        const wrapper = mountTokens(['English', 'Japanese'], true)
        const buttons = wrapper.findAll('[data-testid="mod-token-remove"]')

        expect(buttons.map(button => button.attributes('aria-label'))).toEqual(['Remove English', 'Remove Japanese'])
        expect(buttons.map(button => button.element.tagName)).toEqual(['BUTTON', 'BUTTON'])

        await buttons[1]?.trigger('click')

        expect(wrapper.emitted('remove')).toEqual([[1]])
    })

    it('puts each remove button inside its own chip', () => {
        const wrapper = mountTokens(['English', 'Japanese'], true)
        const chips = wrapper.findAll('[data-testid="mod-token"]')

        expect(chips.map(chip => chip.classes())).toEqual([expect.arrayContaining(['chip']), expect.arrayContaining(['chip'])])
        expect(chips.map(chip => chip.get('[data-testid="mod-token-remove"]').attributes('aria-label')))
            .toEqual(['Remove English', 'Remove Japanese'])
    })

    it('has no remove button unless the picker allows it', () => {
        const wrapper = mountTokens(['MD'])

        expect(wrapper.find('[data-testid="mod-token-remove"]').exists()).toBe(false)
    })
})

describe('ModTokenList focus after a removal', () => {
    afterEach(() => {
        document.body.innerHTML = ''
    })

    /** A picker input and its chips, removing the value the list asks for, as the pickers do. */
    function mountPicker(initial: string[]) {
        const labels = ref([...initial])
        const Host = defineComponent({
            setup: () => () => h('div', [
                h('input', { id: 'picker-input' }),
                h(ModTokenList, {
                    labels: labels.value,
                    removable: true,
                    inputId: 'picker-input',
                    onRemove: (index: number) => {
                        labels.value = withoutIndex(labels.value, index)
                    }
                })
            ])
        })
        return mount(Host, {
            attachTo: document.body,
            global: { plugins: [i18n], stubs: { ChipTag: { props: ['label'], template: '<span>{{ label }}</span>' } } }
        })
    }

    const removeButton = (name: string) => document.querySelector<HTMLButtonElement>(`[aria-label="Remove ${name}"]`)

    it('moves focus to the next chip, then the previous one, then the picker input', async () => {
        const wrapper = mountPicker(['English', 'French', 'German'])

        removeButton('French')?.click()
        await flushPromises()
        expect(document.activeElement).toBe(removeButton('German'))

        removeButton('German')?.click()
        await flushPromises()
        expect(document.activeElement).toBe(removeButton('English'))

        removeButton('English')?.click()
        await flushPromises()
        expect(document.activeElement).toBe(wrapper.get('#picker-input').element)
    })
})

describe('withoutIndex', () => {
    it('drops only the item at that position, even when a label repeats', () => {
        expect(withoutIndex(['a', 'b', 'a'], 2)).toEqual(['a', 'b'])
    })
})

describe('spoken-language picker choices', () => {
    it('does not offer "und", which is not a language', () => {
        expect(SPOKEN_LANGUAGE_CHOICES).not.toContain(Locale.Und)
        expect(SPOKEN_LANGUAGE_CHOICES).toContain(Locale.EnUs)
        expect(spokenLanguageMatches([Locale.Und, Locale.JaJp])).toEqual([Locale.JaJp])
    })
})
