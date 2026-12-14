import { useClinicLandingMode, useRequestHost } from '~/composables/useClinicLanding'
import { clinicLandingRedirectTarget, redirectOnceAt } from '~/utils/clinicLanding'
import { graphqlEndpoint } from '@findadoc/web-base/utils/graphqlEndpoint'
import { cachedHostedClinicIndex, hostedClinicIndex } from '~/utils/hostedClinicIndex'

/**
 * The subdomain is the clinic. The clean path, the breadcrumb, and the
 * shareable `--{id}` address all leave for `{slug}.findadoc.jp`. Returning
 * `navigateTo` from middleware stops the directory page from answering first.
 *
 * The prerender waits for the clinic list. The browser never does: it decides from a list it loaded
 * in the last 30 seconds, and otherwise lets the page open and redirects once the list arrives, so a
 * slow API does not hold hydration or an in-app link to a clinic.
 */
export default defineNuxtRouteMiddleware(async to => {
    const mode = useClinicLandingMode()
    if (mode === 'off' || !to.path.includes('/clinic/')) {
        return
    }

    const host = useRequestHost().host
    const endpoint = graphqlEndpoint()

    if (import.meta.client) {
        const cached = cachedHostedClinicIndex(endpoint)
        const known = cached === undefined ? undefined : clinicLandingRedirectTarget(to.fullPath, mode, cached, host)
        if (known !== undefined) {
            return navigateTo(known, { redirectCode: 301, external: true })
        }
        const router = useRouter()
        void hostedClinicIndex(endpoint).then(sites => {
            const target = clinicLandingRedirectTarget(to.fullPath, mode, sites, host)
            if (target !== undefined) {
                redirectOnceAt(router, to.fullPath, target)
            }
        })
        return
    }

    const sites = await hostedClinicIndex(endpoint)
    const target = clinicLandingRedirectTarget(to.fullPath, mode, sites, host)
    if (target === undefined) {
        return
    }
    return navigateTo(target, { redirectCode: 301, external: true })
})
