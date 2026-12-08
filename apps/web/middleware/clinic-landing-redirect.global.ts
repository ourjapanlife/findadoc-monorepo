import { useClinicLandingMode, useRequestHost } from '~/composables/useClinicLanding'
import { clinicLandingRedirectTarget } from '~/utils/clinicLanding'
import { graphqlEndpoint } from '@findadoc/web-base/utils/graphqlEndpoint'
import { hostedClinicIndex } from '~/utils/hostedClinicIndex'

/**
 * The subdomain is the clinic. The clean path, the breadcrumb, and the
 * shareable `--{id}` address all leave for `{slug}.findadoc.jp`. Returning
 * `navigateTo` from middleware stops the directory page from answering first.
 */
export default defineNuxtRouteMiddleware(async to => {
    const mode = useClinicLandingMode()
    if (mode === 'off' || !to.path.includes('/clinic/')) {
        return
    }

    const sites = await hostedClinicIndex(graphqlEndpoint())
    const target = clinicLandingRedirectTarget(to.fullPath, mode, sites, useRequestHost().host)
    if (target === undefined) {
        return
    }
    return navigateTo(target, { redirectCode: 301, external: true })
})
