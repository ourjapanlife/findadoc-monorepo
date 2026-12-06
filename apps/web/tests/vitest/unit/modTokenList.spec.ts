import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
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

    it('has no remove button unless the picker allows it', () => {
        const wrapper = mountTokens(['MD'])

        expect(wrapper.find('[data-testid="mod-token-remove"]').exists()).toBe(false)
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
