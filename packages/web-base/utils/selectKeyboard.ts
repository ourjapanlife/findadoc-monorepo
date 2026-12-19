const BROWSE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'])

/**
 * True for a key that moves a closed native select to another option without choosing it on
 * purpose: arrows, Home, End, Page keys, and type-ahead letters.
 */
export function isSelectBrowseKey(event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>): boolean {
    if (event.ctrlKey || event.metaKey) {
        return false
    }
    if (BROWSE_KEYS.has(event.key)) {
        // Alt+Arrow opens the list instead of moving through it.
        return !event.altKey
    }
    return event.key.length === 1 && event.key !== ' '
}
