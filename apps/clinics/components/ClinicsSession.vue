<template>
    <slot v-if="state === CLINICS_SESSION_STATE.ready" />
    <ClinicsNotice
        v-else-if="state === CLINICS_SESSION_STATE.error"
        :title="t('clinicsApp.session.errorTitle')"
        :message="t('clinicsApp.session.errorMessage')"
    >
        <button
            type="button"
            class="btn btn-primary mt-6"
            data-testid="clinics-session-retry"
            @click="signIn"
        >
            {{ t('clinicsApp.session.retry') }}
        </button>
    </ClinicsNotice>
    <ClinicsNotice
        v-else
        :title="t('clinicsApp.session.loadingTitle')"
        :message="t('clinicsApp.session.loadingMessage')"
        busy
    />
</template>

<script setup lang="ts">
import { useAuth0 } from '@auth0/auth0-vue'
import { safeReturnPath } from '~/utils/auth0Config'
import {
    CLINICS_AUTH_ERROR,
    CLINICS_SESSION_STATE,
    clinicsAuthError,
    clinicsSessionState,
    startSignIn
} from '~/utils/clinicsSignIn'

/** Every page needs a signed-in account. A signed-out visitor goes to Auth0 and back to the same path. */
const { t } = useI18n()
const route = useRoute()
const auth0 = useAuth0()
const signInFailed = ref(false)
const testToken = useTestAccessToken()

const authenticated = computed(() => testToken === null
    ? auth0.isAuthenticated.value
    : typeof testToken.value === 'string' && testToken.value !== '')

const state = computed(() => clinicsSessionState({
    authLoading: testToken === null && auth0.isLoading.value,
    signInFailed: signInFailed.value,
    authError: testToken === null ? clinicsAuthError(auth0.error.value) : CLINICS_AUTH_ERROR.none,
    authenticated: authenticated.value
}))

async function signIn(): Promise<void> {
    // Testing mode never leaves for Auth0: a spec without the token cookie sees the error screen.
    if (testToken !== null) {
        signInFailed.value = true
        return
    }
    signInFailed.value = false
    const started = await startSignIn(() => auth0.loginWithRedirect({
        appState: { target: safeReturnPath(route.fullPath) }
    }))
    signInFailed.value = !started
}

watch(state, next => {
    if (next === CLINICS_SESSION_STATE.signingIn) {
        void signIn()
    }
}, { immediate: true })
</script>
