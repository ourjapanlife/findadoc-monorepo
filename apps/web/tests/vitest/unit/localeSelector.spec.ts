import { mountSuspended } from '@nuxt/test-utils/runtime'
import { describe, expect, it } from 'vitest'
import LocaleSelector from '~/components/common/LocaleSelector.vue'

describe('LocaleSelector', () => {
    it('marks each language name with its own language, so a screen reader reads it right', async () => {
        const wrapper = await mountSuspended(LocaleSelector)

        expect(wrapper.get('[data-testid="locale-option-ja_JP"]').attributes('lang')).toBe('ja-JP')
        expect(wrapper.get('[data-testid="locale-option-ko_KR"]').attributes('lang')).toBe('ko-KR')
        expect(wrapper.get('[data-testid="locale-option-en_US"]').attributes('lang')).toBe('en-US')
    })
})
