import { isLocaleOnlyNavigation } from '@findadoc/web-base/utils/localePath'

type RouteLike = { path: string, fullPath: string, matched: readonly unknown[] }

/**
 * Whether a finished client navigation should move focus to `<main>`. Only a new page does:
 * not the first load, not a query or hash change on the same page (search filters, anchors),
 * and not a language switch, which keeps focus on the language select.
 */
export function shouldFocusMainAfterNavigation(to: RouteLike, from: RouteLike): boolean {
    if (from.matched.length === 0 || to.path === from.path) {
        return false
    }
    return !isLocaleOnlyNavigation(from.fullPath, to.fullPath)
}

/**
 * Moves focus to the page's `<main>` so a keyboard or screen-reader user starts on the new page,
 * not on the link they left. `<main>` gets `tabindex="-1"` so it can take focus without becoming
 * a tab stop.
 */
export function focusMainContent(doc: Document): boolean {
    const main = doc.querySelector('main')
    if (main === null) {
        return false
    }
    if (!main.hasAttribute('tabindex')) {
        main.setAttribute('tabindex', '-1')
    }
    main.focus({ preventScroll: true })
    return true
}
