import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedText } from '~/composables/useDebouncedText'
import { SEARCH_DEBOUNCE_MS } from '@findadoc/web-base/utils/searchDelay'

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
        vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1)
        expect(debounced.value).toBe('')

        source.value = 'fev'
        await nextTick()
        vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1)
        expect(debounced.value).toBe('')

        vi.advanceTimersByTime(1)
        expect(debounced.value).toBe('fev')
        scope.stop()
    })

    it('is pending from the keystroke until the pause, so "no match" waits', async () => {
        const { scope, source, pending } = start()
        expect(pending.value).toBe(false)

        source.value = 'zzz'
        await nextTick()
        expect(pending.value).toBe(true)

        vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
        expect(pending.value).toBe(false)
        scope.stop()
    })

    it('clears at once, so an old list does not linger', async () => {
        const { scope, source, debounced } = start('fever')

        source.value = 'fevers'
        await nextTick()
        source.value = ''
        await nextTick()
        expect(debounced.value).toBe('')

        vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
        expect(debounced.value).toBe('')
        scope.stop()
    })

    it('applies the typed text on flush', async () => {
        const { scope, source, debounced, flush } = start()

        source.value = 'dent'
        await nextTick()
        flush()
        expect(debounced.value).toBe('dent')

        vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
        expect(debounced.value).toBe('dent')
        scope.stop()
    })

    it('does not update after its scope stops', async () => {
        const { scope, source, debounced } = start()

        source.value = 'eye'
        await nextTick()
        scope.stop()
        vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS)
        expect(debounced.value).toBe('')
    })
})
