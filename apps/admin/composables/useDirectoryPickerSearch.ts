import { onScopeDispose, ref, type Ref } from 'vue'
import { SEARCH_DEBOUNCE_MS } from '@findadoc/web-base/utils/searchDelay'

type PickerSearch<T> = ((filteredItems: Ref<T[]>, inputValue: string) => void) & {
    cancel: () => void
    /** True from the keystroke until the reply lands, so the menu says "Loading", not "no match". */
    pending: Ref<boolean>
    /** True when the last search failed, so the menu says "Search failed", not "no match". */
    failed: Ref<boolean>
}

/**
 * The moderation menus used to filter the first page already loaded.
 * This asks the directory for the typed name, and a late reply cannot replace a newer one.
 * Clearing or blurring the picker cancels a search that has not been applied yet.
 * A failed search empties the menu and sets `failed`, so the picker can say so.
 */
export function useDirectoryPickerSearch<T>(
    search: (query: string) => Promise<T[]>,
    narrow?: (rows: T[]) => T[]
): PickerSearch<T> {
    let request = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const pending = ref(false)
    const failed = ref(false)

    function cancel() {
        request += 1
        pending.value = false
        failed.value = false
        if (timer !== undefined) {
            clearTimeout(timer)
            timer = undefined
        }
    }

    function apply(filteredItems: Ref<T[]>, inputValue: string) {
        cancel()
        if (inputValue.trim() === '') {
            return
        }
        const current = request
        pending.value = true
        timer = setTimeout(() => {
            void search(inputValue).then(rows => {
                if (current !== request) {
                    return
                }
                filteredItems.value = narrow ? narrow(rows) : rows
                pending.value = false
            }).catch((error: unknown) => {
                if (current !== request) {
                    return
                }
                pending.value = false
                // Old rows under a failed query would read as its results.
                filteredItems.value = []
                failed.value = true
                console.error('Directory picker search failed', error)
            })
        }, SEARCH_DEBOUNCE_MS)
    }

    const pickerSearch = Object.assign(apply, { cancel, pending, failed })
    onScopeDispose(cancel)
    return pickerSearch
}
