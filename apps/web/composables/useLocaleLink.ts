import { useRoute } from '#imports'
import { linkPathInLocale } from '~/utils/directoryLocales'
import { localeCodeFromPath } from '@findadoc/web-base/utils/localePath'

/**
 * Internal links in the current page's language, where the site has that page (`linkPathInLocale`).
 * `linkTo` takes a path. `linkRoute` also takes a route with a `path`, such as `{ path: '/search', query }`.
 */
export function useLocaleLink() {
    const route = useRoute()
    const linkTo = (path: string) => linkPathInLocale(path, localeCodeFromPath(route.path))
    const linkRoute = <T extends { path: string }>(target: string | T): string | T =>
        (typeof target === 'string' ? linkTo(target) : { ...target, path: linkTo(target.path) })
    return { linkTo, linkRoute }
}
