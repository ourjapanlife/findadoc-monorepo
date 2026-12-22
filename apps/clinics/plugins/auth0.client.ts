import { createAuth0 } from '@auth0/auth0-vue'
import { setAuthTokenProvider } from '@findadoc/web-base/utils/authToken'
import { AUTH0_API_AUDIENCE, auth0ClientOptions } from '~/utils/auth0Config'

/**
 * Signs clinic owners and staff in with Auth0 and gives the GraphQL client their token. In testing
 * mode the token comes from the e2e cookie instead (`utils/testingMode.ts`).
 */
export default defineNuxtPlugin(nuxtApp => {
    const auth0 = createAuth0(auth0ClientOptions(window.location.origin))
    nuxtApp.vueApp.use(auth0)

    const testToken = useTestAccessToken()
    if (testToken !== null) {
        setAuthTokenProvider(async () => testToken.value ?? undefined)
        return
    }

    setAuthTokenProvider(async () => {
        if (!auth0.isAuthenticated.value) {
            return undefined
        }
        return await auth0.getAccessTokenSilently({ authorizationParams: { audience: AUTH0_API_AUDIENCE } })
    })
})
