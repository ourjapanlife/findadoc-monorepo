import { defineNuxtPlugin, useRouter } from '#imports'
import { useGoogleTagIds } from '~/composables/useConsent'
import { googleTagAfterNavigation, googleTagNavigation } from '~/utils/analyticsExclusions'
import { isGoogleTagLoaded, loadGoogleTag, parseConsentCookie, restoreConsent } from '~/utils/consent'

/**
 * Loads the Google tag on page load only for a visitor who already accepted.
 * Everyone else gets nothing until they choose in the banner (useConsent).
 * Booking and signed-in pages never run it: gtag.js cannot be unloaded and counts
 * history changes, so a client navigation into one of them becomes a full page load.
 */
export default defineNuxtPlugin(() => {
    const tagIds = useGoogleTagIds()
    restoreConsent(tagIds, window, document)

    const router = useRouter()
    router.beforeEach(to => {
        if (googleTagNavigation(to.path, isGoogleTagLoaded(document)) === 'reload') {
            window.location.assign(to.fullPath)
            return false
        }
        return true
    })
    // Leaving a booking page loads the tag the visitor accepted there; reaching one with it loaded reloads.
    router.afterEach((to, from, failure) => {
        const next = googleTagAfterNavigation({
            toPath: to.path,
            failed: failure !== undefined,
            tagLoaded: isGoogleTagLoaded(document),
            consentGranted: parseConsentCookie(document.cookie) === 'granted'
        })
        if (next === 'reload') {
            window.location.assign(to.fullPath)
        } else if (next === 'load') {
            loadGoogleTag(tagIds, window, document)
        }
    })
})
