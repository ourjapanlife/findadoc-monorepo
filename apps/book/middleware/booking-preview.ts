import { clinicPreviewGate, useClinicLandingMode } from '@findadoc/web-base/composables/useClinicPreview'

/**
 * The Book form is behind the clinic preview cookie, like the site's clinic landings. The cookie
 * is this host's own: links from the site and clinic hosts carry `?preview=1` to set it here.
 */
export default defineNuxtRouteMiddleware(to => clinicPreviewGate(to, useClinicLandingMode()))
