import { useAuth0 } from '@auth0/auth0-vue'
import { clearQueryCache } from '@findadoc/web-base/utils/queryClient'
import { useMyBookingClinicsStore } from '~/stores/myBookingClinicsStore'

/** Signs out of Auth0. Cached reads and the clinic list go first, so nothing outlives the session. */
export function useClinicsSignOut(): () => Promise<void> {
    const auth0 = useAuth0()
    const { $queryClient } = useNuxtApp()
    const myBookingClinicsStore = useMyBookingClinicsStore()
    const testToken = useTestAccessToken()

    return async () => {
        clearQueryCache($queryClient)
        myBookingClinicsStore.reset()
        if (testToken !== null) {
            testToken.value = null
        }
        await auth0.logout({ logoutParams: { returnTo: window.location.origin } })
    }
}
