import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEXT_SEARCH_DELAY_MS, useDebouncedText } from '~/composables/useDebouncedText'

function start(initial = '') {
    const scope = effectScope()
    const source = ref(initial)
    const result = scope.run(() => useDebouncedText(source))
    if (result === undefined) {
        throw new Error('debounced text did not start')
    }
    return { scope, source, ...result }
}

describe('useDebouncedText', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('waits for typing to pause before it follows the text', async () => {
        const { scope, source, debounced } = start()

        source.value = 'f'
        await nextTick()
        source.value = 'fe'
        await nextTick()
        vi.advanceTimersByTime(TEXT_SEARCH_DELAY_MS - 1)
        expect(debounced.value).toBe('')

        source.value = 'fev'
        await nextTick()
        vi.advanceTimersByTime(TEXT_SEARCH_DELAY_MS - 1)
        expect(debounced.value).toBe('')

        vi.advanceTimersByTime(1)
        expect(debounced.value).toBe('fev')
        scope.stop()
    })

    it('clears at once, so an old list does not linger', async () => {
        const { scope, source, debounced } = start('fever')

        source.value = 'fevers'
        await nextTick()
        source.value = ''
        await nextTick()
        expect(debounced.value).toBe('')

        vi.advanceTimersByTime(TEXT_SEARCH_DELAY_MS)
        expect(debounced.value).toBe('')
        scope.stop()
    })

    it('applies the typed text on flush', async () => {
        const { scope, source, debounced, flush } = start()

        source.value = 'dent'
        await nextTick()
        flush()
        expect(debounced.value).toBe('dent')

        vi.advanceTimersByTime(TEXT_SEARCH_DELAY_MS)
        expect(debounced.value).toBe('dent')
        scope.stop()
    })

    it('does not update after its scope stops', async () => {
        const { scope, source, debounced } = start()

        source.value = 'eye'
        await nextTick()
        scope.stop()
        vi.advanceTimersByTime(TEXT_SEARCH_DELAY_MS)
        expect(debounced.value).toBe('')
    })
})
