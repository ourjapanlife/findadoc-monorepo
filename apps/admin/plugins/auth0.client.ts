import { createAuth0 } from '@auth0/auth0-vue'
import { setAuthTokenProvider } from '@findadoc/web-base/utils/authToken'
import { AUTH0_API_AUDIENCE, auth0ClientId, auth0ClientOptions } from '~/utils/auth0Config'

/**
 * Signs moderators and admins in with Auth0 and gives the GraphQL client their token. With no
 * client id configured, nothing is installed and the app says sign-in is not set up.
 */
export default defineNuxtPlugin(nuxtApp => {
    const clientId = auth0ClientId(useRuntimeConfig().public.auth0ClientId)
    if (clientId === null) {
        return
    }

    const auth0 = createAuth0(auth0ClientOptions(clientId, window.location.origin))
    nuxtApp.vueApp.use(auth0)

    setAuthTokenProvider(async () => {
        if (!auth0.isAuthenticated.value) {
            return undefined
        }
        return await auth0.getAccessTokenSilently({ authorizationParams: { audience: AUTH0_API_AUDIENCE } })
    })
})
