import { siteOrigin } from '@findadoc/web-base/utils/booking/bookUrl'
import { clinicLogoSrc } from '@findadoc/web-base/utils/booking/clinicBranding'
import { localizedPath } from '@findadoc/web-base/utils/localePath'
import type { ClinicBranding } from '@findadoc/graphql'

function pageHost(): string | undefined {
    return typeof window === 'undefined' ? undefined : window.location.host
}

/**
 * A page of the Find a Doc site, in the reader's language, as an absolute URL. The site is
 * another app: a path here would open the book app's 404. Local dev links to the local site.
 */
export function siteUrl(path: string, localeCode: string): string {
    return `${siteOrigin(pageHost())}${localizedPath(path, localeCode)}`
}

/**
 * The clinic logo's URL. A stored logo is a file of the site, so it loads from there.
 * Null when the clinic has no logo or the stored path is unsafe.
 */
export function clinicLogoUrl(branding: ClinicBranding): string | null {
    const path = clinicLogoSrc(branding)
    return path === null ? null : `${siteOrigin(pageHost())}${path}`
}
