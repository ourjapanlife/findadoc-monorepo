import { useAuth0 } from '@auth0/auth0-vue'
import { clearQueryCache } from '@findadoc/web-base/utils/queryClient'
import { useModerationSubmissionUnsavedStore } from '~/stores/moderationSubmissionUnsavedStore'

/**
 * Signs out of Auth0. An open form with unsaved changes asks first. Cached reads and scopes go
 * before the redirect, so nothing outlives the session.
 */
export function useAdminSignOut(): () => void {
    const auth0 = useAuth0()
    const { $queryClient } = useNuxtApp()
    const adminScopes = useAdminScopes()
    const unsavedStore = useModerationSubmissionUnsavedStore()
    const testToken = useTestAccessToken()

    return () => {
        unsavedStore.runLeaveOr(async () => {
            clearQueryCache($queryClient)
            adminScopes.value = []
            if (testToken !== null) {
                testToken.value = null
            }
            await auth0.logout({ logoutParams: { returnTo: window.location.origin } })
        })
    }
}
