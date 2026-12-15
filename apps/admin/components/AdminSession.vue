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
import { fetchEffectiveScopes } from '~/utils/currentUserAccess'

const { t } = useI18n()
const route = useRoute()
const auth0 = useAuth0()
const adminScopes = useAdminScopes()
const scopes = ref<string[] | null | undefined>(undefined)
const signInFailed = ref(false)
const signOut = useAdminSignOut()
let scopeRequest: Promise<void> | undefined

const state = computed(() => adminSessionState({
    authLoading: auth0.isLoading.value,
    authFailed: signInFailed.value || (auth0.error.value !== undefined && auth0.error.value !== null),
    authenticated: auth0.isAuthenticated.value,
    scopes: scopes.value
}))

async function signIn() {
    try {
        await auth0.loginWithRedirect({ appState: { target: safeReturnPath(route.fullPath) } })
    } catch {
        // Auth0 rejects before leaving the page, for example when storage is blocked.
        signInFailed.value = true
    }
}

async function loadScopes() {
    const loaded = await fetchEffectiveScopes()
    adminScopes.value = loaded ?? []
    scopes.value = loaded
}

// Signed in and loading share one state, so watch Auth0 too: its sign-in settles after mount.
watch([state, auth0.isAuthenticated], async ([next, authenticated]) => {
    if (next === ADMIN_SESSION_STATE.signingIn) {
        await signIn()
        return
    }
    if (next === ADMIN_SESSION_STATE.loading && authenticated && scopes.value === undefined && !scopeRequest) {
        scopeRequest = loadScopes().finally(() => {
            scopeRequest = undefined
        })
        await scopeRequest
    }
}, { immediate: true })
</script>
