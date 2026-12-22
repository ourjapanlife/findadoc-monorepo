import { isGeographyHubRoute } from './hubPath'
import { isGuidePath } from './guides'
import {
    DEFAULT_LOCALE_CODE,
    DIRECTORY_PRERENDER_LOCALE_CODES,
    HUB_PRERENDER_LOCALE_CODES,
    localeCodeFromPath,
    localizedPath,
    unlocalizedPath,
    withLocales
} from '@findadoc/web-base/utils/localePath'

/** First segments that are never a hub, even though `RESERVED_HUB_SEGMENTS` does not name all of them. */
const NON_HUB_DIRECTORY_SEGMENTS = new Set(['clinic', 'doctor', 'book'])

function isHubOrFacetPath(path: string): boolean {
    const bare = unlocalizedPath(path)
    const first = bare.split('/')[1] ?? ''
    return !NON_HUB_DIRECTORY_SEGMENTS.has(first) && isGeographyHubRoute(bare)
}

/**
 * Locales a directory path is generated, indexed, and listed in. Hub and facet pages
 * (`/tokyo`, `/tokyo/dentistry`) are translated template text and get the wider list.
 * Clinic and doctor pages are mostly English and Japanese data and get only those two.
 * Lives apart from `localePath.ts` because `hubPath.ts` imports that file.
 */
export function directoryLocaleCodesForPath(path: string): readonly string[] {
    // Guides are written in the hub locales too.
    return isHubOrFacetPath(path) || isGuidePath(path) ? HUB_PRERENDER_LOCALE_CODES : DIRECTORY_PRERENDER_LOCALE_CODES
}

/** True when `nuxi generate` writes this directory URL in the locale its prefix names. */
export function isPrerenderedDirectoryPath(path: string): boolean {
    return directoryLocaleCodesForPath(path).includes(localeCodeFromPath(path))
}

/** Each directory path in every locale `nuxi generate` writes for it, default locale first. */
export function withDirectoryLocaleVariants(paths: readonly string[]): string[] {
    return paths.flatMap(path => withLocales([path], directoryLocaleCodesForPath(path)))
}

/**
 * An internal link from a page in `localeCode`: the target in the same language when the site has
 * that page, else the English one. Clinic and doctor pages exist in English and Japanese, hubs and
 * guides in the hub locales, and every other page in every locale. External links stay as they are.
 */
export function linkPathInLocale(path: string, localeCode: string): string {
    if (!path.startsWith('/') || path.startsWith('//')) {
        return path
    }
    const bare = unlocalizedPath(path)
    const code = !isDirectoryPath(bare) || directoryLocaleCodesForPath(bare).includes(localeCode)
        ? localeCode
        : DEFAULT_LOCALE_CODE
    return localizedPath(path, code)
}

/** True for clinic, doctor, hub, facet, and guide pages: the pages generated in only some locales. */
export function isDirectoryPath(path: string): boolean {
    const bare = unlocalizedPath(path)
    const first = bare.split('/')[1] ?? ''
    return first === 'clinic' || first === 'doctor' || isHubOrFacetPath(bare) || isGuidePath(bare)
}

/**
 * Locales the language switcher offers on `path`. A directory page offers only the locales it is
 * generated in, so the switcher never sends a visitor to a URL that answers 404 on reload. The
 * current locale stays in the list so the select can show it.
 */
export function switchableLocaleCodes(
    codes: readonly string[],
    path: string,
    currentCode: string
): string[] {
    if (!isDirectoryPath(path)) {
        return [...codes]
    }
    const published = directoryLocaleCodesForPath(path)
    return codes.filter(code => code === currentCode || published.includes(code))
}
