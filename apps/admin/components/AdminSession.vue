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
const signOut = useAdminSignOut()

const state = computed(() => adminSessionState({
    configured: true,
    authLoading: auth0.isLoading.value,
    authFailed: auth0.error.value !== undefined && auth0.error.value !== null,
    authenticated: auth0.isAuthenticated.value,
    scopes: scopes.value
}))

watch(state, async next => {
    if (next === ADMIN_SESSION_STATE.signingIn) {
        await auth0.loginWithRedirect({ appState: { target: safeReturnPath(route.fullPath) } })
        return
    }
    if (next === ADMIN_SESSION_STATE.loading && auth0.isAuthenticated.value && scopes.value === undefined) {
        const loaded = await fetchEffectiveScopes()
        adminScopes.value = loaded ?? []
        scopes.value = loaded
    }
}, { immediate: true })
</script>
