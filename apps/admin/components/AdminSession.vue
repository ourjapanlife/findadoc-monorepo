<template>
    <slot v-if="state === ADMIN_SESSION_STATE.ready" />
    <AdminNotice
        v-else-if="state === ADMIN_SESSION_STATE.noAccess"
        :title="t('admin.session.noAccessTitle')"
        :message="t('admin.session.noAccessMessage')"
    >
        <button
            type="button"
            class="btn btn-secondary mt-6"
            data-testid="admin-sign-out"
            @click="signOut"
        >
            {{ t('admin.signOut') }}
        </button>
    </AdminNotice>
    <AdminNotice
        v-else-if="state === ADMIN_SESSION_STATE.error"
        :title="t('admin.session.errorTitle')"
        :message="t('admin.session.errorMessage')"
    />
    <AdminNotice
        v-else
        :title="t('admin.session.loadingTitle')"
        :message="t('admin.session.loadingMessage')"
        busy
    />
</template>

<script setup lang="ts">
import { useAuth0 } from '@auth0/auth0-vue'
import { safeReturnPath } from '~/utils/auth0Config'
import { ADMIN_SESSION_STATE, adminSessionState } from '~/utils/adminSession'
import { singleFlight, startSignIn, watchAdminSession } from '~/utils/adminSignIn'
import { fetchEffectiveScopes } from '~/utils/currentUserAccess'

const { t } = useI18n()
const route = useRoute()
const auth0 = useAuth0()
const adminScopes = useAdminScopes()
const scopes = ref<string[] | null | undefined>(undefined)
const signInFailed = ref(false)
const signOut = useAdminSignOut()
const testToken = useTestAccessToken()

const authenticated = computed(() => testToken === null
    ? auth0.isAuthenticated.value
    : typeof testToken.value === 'string' && testToken.value !== '')

const state = computed(() => adminSessionState({
    authLoading: testToken === null && auth0.isLoading.value,
    authFailed: signInFailed.value || (auth0.error.value !== undefined && auth0.error.value !== null),
    authenticated: authenticated.value,
    scopes: scopes.value
}))

async function signIn() {
    // Testing mode never leaves for Auth0: a spec without the token cookie sees the error screen.
    if (testToken !== null) {
        signInFailed.value = true
        return
    }
    const started = await startSignIn(() => auth0.loginWithRedirect({
        appState: { target: safeReturnPath(route.fullPath) }
    }))
    signInFailed.value = !started
}

const loadScopes = singleFlight(async () => {
    const loaded = await fetchEffectiveScopes()
    adminScopes.value = loaded ?? []
    scopes.value = loaded
})

watchAdminSession(
    { state, authenticated, scopesLoaded: () => scopes.value !== undefined },
    { signIn, loadScopes }
)
</script>
