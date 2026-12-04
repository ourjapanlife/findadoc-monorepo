import type { Directive } from 'vue'

/**
 * Sets a textarea's height so all of its text shows without an inner scrollbar.
 * The CSS min-height still applies, so an empty field keeps its usual size.
 */
export function fitTextareaToContent(textarea: HTMLTextAreaElement): void {
    // A hidden field (v-show, a closed section) measures 0. It is fitted again once it shows.
    if (textarea.offsetParent === null && textarea.getClientRects().length === 0) return
    textarea.style.height = 'auto'
    const style = getComputedStyle(textarea)
    const borders = (Number.parseFloat(style.borderTopWidth) || 0) + (Number.parseFloat(style.borderBottomWidth) || 0)
    textarea.style.height = `${textarea.scrollHeight + borders}px`
}

type AutoGrowState = {
    observer: ResizeObserver | null
    onInput: () => void
    width: number
}

const autoGrowStates = new WeakMap<HTMLTextAreaElement, AutoGrowState>()

/**
 * `v-auto-grow` on a textarea: it grows with its text in preview and in edit mode, so a
 * moderator reads a whole note without scrolling inside the field. It refits when the value
 * changes from code (a record loads), when the user types, and when the field's width changes.
 */
export const vAutoGrow: Directive<HTMLTextAreaElement> = {
    mounted(textarea) {
        const state: AutoGrowState = {
            observer: null,
            onInput: () => fitTextareaToContent(textarea),
            width: 0
        }
        textarea.addEventListener('input', state.onInput)
        if (typeof ResizeObserver !== 'undefined') {
            // Only a width change rewraps the text. Reacting to height would refit after every fit.
            state.observer = new ResizeObserver(entries => {
                const width = entries[0]?.contentRect.width ?? 0
                if (width === state.width) return
                state.width = width
                fitTextareaToContent(textarea)
            })
            state.observer.observe(textarea)
        }
        autoGrowStates.set(textarea, state)
        fitTextareaToContent(textarea)
    },
    updated(textarea) {
        fitTextareaToContent(textarea)
    },
    beforeUnmount(textarea) {
        const state = autoGrowStates.get(textarea)
        if (!state) return
        textarea.removeEventListener('input', state.onInput)
        state.observer?.disconnect()
        autoGrowStates.delete(textarea)
    }
}
