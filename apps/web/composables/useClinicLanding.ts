import type { RouteLocationNormalized } from 'vue-router'
import type { abortNavigation } from '#imports'
import { useRequestURL } from '#imports'
import { clinicPreviewGate } from '@findadoc/web-base/composables/useClinicPreview'
import type { ClinicLandingMode } from '@findadoc/web-base/utils/clinicPreview'
import { markClinicHostReady } from '~/utils/clinicLanding'

export { useClinicLandingMode, useClinicPreviewAccess } from '@findadoc/web-base/composables/useClinicPreview'

/**
 * `host:port` the request arrived on. `useRequestURL` follows the generated
 * site URL during hydration of `index.html`. The clinic host is the address
 * bar, so the browser reads `window.location` itself.
 */
export function useRequestHost(): { host: string, hostname: string } {
    if (import.meta.client) {
        return { host: window.location.host, hostname: window.location.hostname }
    }
    const url = useRequestURL()
    return { host: url.host, hostname: url.hostname }
}

/**
 * The preview gate for a landing navigation. A 404 during hydration never reaches `app.vue`
 * `onMounted`, so a clinic host is unhidden before the 404.
 */
export function clinicLandingGate(
    to: RouteLocationNormalized,
    mode: ClinicLandingMode
): ReturnType<typeof abortNavigation> | undefined {
    return clinicPreviewGate(to, mode, markClinicHostReady)
}
