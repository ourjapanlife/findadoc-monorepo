import type { RouteLocationNormalized } from 'vue-router'
import { abortNavigation, createError, useCookie, useRuntimeConfig } from '#imports'
import {
    CLINIC_LANDING_PREVIEW_COOKIE,
    CLINIC_LANDING_PREVIEW_MAX_AGE,
    clinicLandingAccess,
    clinicLandingMode,
    clinicLandingPreviewFlag,
    type ClinicLandingMode
} from '../utils/clinicPreview'

/** The build's preview mode. Every app on the layer reads this one value. */
export function useClinicLandingMode(): ClinicLandingMode {
    return clinicLandingMode(useRuntimeConfig().public.onlineClinic)
}

function useClinicPreviewCookie() {
    return useCookie<string | null>(CLINIC_LANDING_PREVIEW_COOKIE, {
        path: '/',
        sameSite: 'lax',
        maxAge: CLINIC_LANDING_PREVIEW_MAX_AGE,
        // The default codec writes the JSON `"1"` and reads a bare `1` back as a number.
        // Store the bare value so `online_clinic_preview=1` means the same everywhere.
        encode: value => value ?? '',
        decode: value => value ?? null
    })
}

/**
 * Whether this browser may see preview-only surfaces (clinic landings and booking),
 * without changing the cookie. Call this in setup and the returned check in
 * `onMounted`: prerendered HTML has no cookie, so a link it hides must never be
 * in the static page.
 */
export function useClinicPreviewAccess(): () => boolean {
    const mode = useClinicLandingMode()
    const cookie = useClinicPreviewCookie()
    return () => {
        const preview = clinicLandingPreviewFlag(undefined, import.meta.client ? window.location.search : undefined)
        const access = clinicLandingAccess(mode, preview, cookie.value)
        return access === 'allow' || access === 'grant'
    }
}

/**
 * The preview gate for a navigation. `?preview=1` stores the cookie and `?preview=0` clears it.
 * Returns the 404 to hand back from route middleware, or `undefined` when the navigation may
 * continue. `onDeny` runs in the browser before the 404.
 */
export function clinicPreviewGate(
    to: RouteLocationNormalized,
    mode: ClinicLandingMode,
    onDeny?: () => void
): ReturnType<typeof abortNavigation> | undefined {
    // Amplify can serve a page's payload at another path, so the address bar is the source of
    // truth in the browser.
    const preview = clinicLandingPreviewFlag(
        to.query.preview,
        import.meta.client ? window.location.search : undefined
    )
    const cookie = useClinicPreviewCookie()

    switch (clinicLandingAccess(mode, preview, cookie.value)) {
        case 'grant':
            cookie.value = '1'
            return undefined
        case 'allow':
            return undefined
        case 'revoke':
            cookie.value = null
            break
        case 'deny':
            break
    }

    if (import.meta.client) {
        onDeny?.()
    }

    return abortNavigation(createError({ statusCode: 404, statusMessage: 'Page not found' }))
}
