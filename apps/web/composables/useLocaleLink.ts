import { useRoute } from '#imports'
import { linkPathInLocale } from '~/utils/directoryLocales'
import { localeCodeFromPath } from '~/utils/localePath'

/**
 * Internal links in the current page's language, where the site has that page (`linkPathInLocale`).
 * Takes a path or a route with a `path`, such as `{ path: '/search', query }`.
 */
export function useLocaleLink() {
    const route = useRoute()
    const inLocale = (path: string) => linkPathInLocale(path, localeCodeFromPath(route.path))

    return <T extends { path: string }>(target: string | T): string | T =>
        (typeof target === 'string' ? inLocale(target) : { ...target, path: inLocale(target.path) })
}
