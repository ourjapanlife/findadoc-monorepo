import { defineStore } from 'pinia'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { auth0 } from '../utils/auth0.js'
import { buildLoginRoute, getAuth0AuthorizationParams, resolveAuthReturnPath } from '~/utils/auth0Config'
import { useLoadingStore } from '@findadoc/web-base/stores/loadingStore'
import { useCookie, useNuxtApp, useRuntimeConfig } from '#app'
import { useTranslation } from '@findadoc/web-base/composables/useTranslation'
import { localeCodeFromPath, localizedPath, unlocalizedPath } from '@findadoc/web-base/utils/localePath'
import { clearQueryCache } from '@findadoc/web-base/utils/queryClient'

export const useAuthStore = defineStore('authStore', () => {
    const runtimeConfig = useRuntimeConfig()
    const { $queryClient } = useNuxtApp()
    const isTestingMode = !!runtimeConfig.public.isTestingMode
    const route = useRoute()
    const router = useRouter()

    const userId = computed(() => {
        if (isTestingMode)
            //we use the id_token cookie name for testing, but it's long so we just use the first 5 characters
            return useCookie('id_token').value?.substring(0, 5) ?? 'unknown user'
        return auth0.user.value?.['https://findadoc.jp/user_metadata']?.displayName ?? auth0?.user.value?.name ?? 'unknown user'
    })

    const userProfileImage = computed(() => {
        // If no source is returned, return an empty string so we can display the placeholder profile icon
        if (isTestingMode)
            return useCookie('id_token').value?.substring(0, 5) ?? ''
        return auth0?.user.value?.['https://findadoc.jp/user_metadata']?.displayImage ?? auth0?.user.value?.picture ?? ''
    })

    const isLoadingAuth = computed(() => auth0?.isLoading.value ?? true)

    const isLoggedIn = computed(() => {
        if (isTestingMode) {
            // A missing cookie reads as undefined. Without this check every e2e visitor counts as signed in.
            const authToken = useCookie('authToken').value
            return authToken !== null && authToken !== undefined
        }
        return auth0?.isAuthenticated.value ?? false
    })

    async function login() {
        //set the loading visual state
        const loadingStore = useLoadingStore()

        try {
            loadingStore.setIsLoading(true)
            await waitForAuth0ToLoad()

            if (isLoggedIn.value) {
                return
            }

            await auth0.loginWithRedirect({
                appState: { target: resolveAuthReturnPath(route.fullPath) },
                authorizationParams: getAuth0AuthorizationParams(undefined, localeCodeFromPath(route.fullPath))
            })

            //set the loading visual state back to normal
            loadingStore.setIsLoading(false)
        } catch (error) {
            //set the loading visual state back to normal
            loadingStore.setIsLoading(false)
            console.error(useTranslation('authErrors.loggingIn'), `${JSON.stringify(error)}`)
        }
    }

    async function logout() {
        // Before anything else: moderation and booking reads must not outlive the session.
        clearQueryCache($queryClient)

        //Clear the following cookies when they are used in testing
        useCookie('auth_token').value = null
        useCookie('id_token').value = null
        useCookie('authToken').value = null

        //Logout from Auth0
        await auth0.logout({
            logoutParams: { returnTo: import.meta.client ? window.location.origin : undefined }
        })
    }

    async function getAuthBearerToken() {
        try {
            if (isTestingMode) {
                return useCookie('auth_token').value ?? undefined
            }

            await waitForAuth0ToLoad()

            if (!auth0?.isAuthenticated.value) {
                return undefined
            }

            return await auth0.getAccessTokenSilently({
                authorizationParams: getAuth0AuthorizationParams()
            })
        } catch (error) {
            console.error(useTranslation('authErrors.authBearerToken'), `${JSON.stringify(error)}`)
        }
    }

    //Note: This is use for async functions that need to wait for the auth0 object to be ready.
    //If not within an async function, use the `isLoadingAuth` computed property instead.
    async function waitForAuth0ToLoad() {
        const timeoutMs = 10000

        return new Promise<void>((resolve, reject) => {
            const startTime = Date.now()

            watch(
                () => auth0?.isLoading.value ?? true,
                isAuthStillLoading => {
                    if (!isAuthStillLoading) {
                        resolve()
                    } else if (Date.now() - startTime > timeoutMs) {
                        console.error(useTranslation('authErrors.tenSecondTimeout'))
                        reject(new Error(useTranslation('authErrors.tenSecondTimeout')))
                    }
                },
                { immediate: true }
            )
        })
    }

    const redirectIfUnauthenticatedUser = async (
        routePath: string,
        doesTheUserHaveAccess: Ref<boolean>
    ) => {
        const currentPath = unlocalizedPath(route.path)
        const guardedPath = unlocalizedPath(routePath)
        if (currentPath !== guardedPath && !currentPath.startsWith(`${guardedPath}/`)) {
            return
        }

        if (isLoadingAuth.value) {
            return
        }

        if (isLoggedIn.value) {
            doesTheUserHaveAccess.value = true
            return
        }

        // Signed out is not "no permission": send the visitor to sign in, then back here.
        doesTheUserHaveAccess.value = false
        const loginRoute = buildLoginRoute(route.fullPath)
        await router.replace({
            path: localizedPath(loginRoute.path, localeCodeFromPath(route.path)),
            query: loginRoute.query
        })
    }

    return { userId,
        userProfileImage,
        isLoggedIn,
        isLoadingAuth,
        login,
        logout,
        getAuthBearerToken,
        waitForAuth0ToLoad,
        redirectIfUnauthenticatedUser }
})
