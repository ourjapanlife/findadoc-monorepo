import type { ClinicBranding } from '@findadoc/graphql'
import { clinicLogoSrc } from '@findadoc/web-base/utils/booking/clinicBranding'
import { SITE_ORIGIN } from '@findadoc/web-base/utils/site'

/**
 * The clinic logo's URL. A stored logo is a path on findadoc.jp, where the clinic pages serve it,
 * so this app loads it from there. Null when the clinic has no logo or the stored path is unsafe.
 */
export function clinicLogoUrl(branding: ClinicBranding): string | null {
    const path = clinicLogoSrc(branding)
    return path === null ? null : `${SITE_ORIGIN}${path}`
}
