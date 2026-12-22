import type { Ref } from 'vue'
import { isTestingModeValue, TEST_ACCESS_TOKEN_COOKIE } from '~/utils/testingMode'

/** The e2e access token cookie in testing mode, or null on every other build. */
export function useTestAccessToken(): Ref<string | null | undefined> | null {
    if (!isTestingModeValue(useRuntimeConfig().public.isTestingMode)) {
        return null
    }
    return useCookie<string | null | undefined>(TEST_ACCESS_TOKEN_COOKIE)
}
