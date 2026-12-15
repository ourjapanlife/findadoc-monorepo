import { useAuth0 } from '@auth0/auth0-vue'
import { clearQueryCache } from '@findadoc/web-base/utils/queryClient'

/** Signs out of Auth0. Cached reads and scopes go first, so nothing outlives the session. */
export function useAdminSignOut(): () => Promise<void> {
    const auth0 = useAuth0()
    const { $queryClient } = useNuxtApp()
    const adminScopes = useAdminScopes()

    return async () => {
        clearQueryCache($queryClient)
        adminScopes.value = []
        await auth0.logout({ logoutParams: { returnTo: window.location.origin } })
    }
}
