import { setAuthTokenProvider } from '@findadoc/web-base/utils/authToken'

/** The site signs in with Auth0, so API requests take their bearer token from the auth store. */
export default defineNuxtPlugin({
    name: 'auth-token',
    setup() {
        setAuthTokenProvider(() => useAuthStore().getAuthBearerToken())
    }
})
