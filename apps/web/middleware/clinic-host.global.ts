import { clinicLandingGate, useClinicLandingMode, useRequestHost } from '~/composables/useClinicLanding'
import {
    clinicHostLandingTarget,
    clinicLandingHostSlug,
    isClinicHostSurface
} from '~/utils/clinicLanding'

/**
 * A clinic hostname opens the clinic at `/` and booking at `/book`. Other pages
 * on that host come back to `/`. The preview cookie is the same gate as
 * `/clinic/{slug}` on the main site. A missing path that the host answered with the
 * 404 page clears that error on the way, so the clinic renders at `/`.
 */
export default defineNuxtRouteMiddleware(async to => {
    const mode = useClinicLandingMode()
    const { hostname } = useRequestHost()
    if (mode === 'off' || clinicLandingHostSlug(hostname) === undefined) {
        return
    }

    if (isClinicHostSurface(to.path)) {
        return clinicLandingGate(to, mode)
    }

    const target = clinicHostLandingTarget(hostname, to.path, mode)
    if (target === undefined || target === to.path) {
        return
    }

    if (useError().value) {
        await clearError()
    }
    return navigateTo({ path: target, query: to.query }, { redirectCode: 301 })
})
