import { onScopeDispose, ref, watch, type Ref } from 'vue'

/** How long typing must pause before a local search runs again. */
export const TEXT_SEARCH_DELAY_MS = 150

type DebouncedText = {
    /** The text once typing has paused. Cleared text applies at once, so an old list never lingers. */
    debounced: Ref<string>
    /** Apply the current text now, such as before a keyboard pick. */
    flush: () => void
}

/** Follows `source` after a pause, so a search over the whole directory does not run on every keystroke. */
export function useDebouncedText(source: Ref<string>, delayMs = TEXT_SEARCH_DELAY_MS): DebouncedText {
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
    return { debounced, flush }
}
