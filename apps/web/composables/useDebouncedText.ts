import { computed, onScopeDispose, ref, watch, type ComputedRef, type Ref } from 'vue'
import { SEARCH_DEBOUNCE_MS } from '@findadoc/web-base/utils/searchDelay'

type DebouncedText = {
    /** The text once typing has paused. Cleared text applies at once, so an old list never lingers. */
    debounced: Ref<string>
    /** True while typed text waits for the pause. A box shows no "no match" until it is false. */
    pending: ComputedRef<boolean>
    /** Apply the current text now, such as before a keyboard pick. */
    flush: () => void
}

/** Follows `source` after a pause, so a search over the whole directory does not run on every keystroke. */
export function useDebouncedText(source: Ref<string>, delayMs = SEARCH_DEBOUNCE_MS): DebouncedText {
    const debounced = ref(source.value)
    let timer: ReturnType<typeof setTimeout> | undefined

    function cancel() {
        if (timer !== undefined) {
            clearTimeout(timer)
            timer = undefined
        }
    }

    function flush() {
        cancel()
        debounced.value = source.value
    }

    watch(source, value => {
        cancel()
        if (value.trim() === '') {
            debounced.value = value
            return
        }
        timer = setTimeout(flush, delayMs)
    })

    onScopeDispose(cancel)
    return { debounced, pending: computed(() => source.value !== debounced.value), flush }
}
