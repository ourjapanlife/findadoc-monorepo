import { defineStore } from 'pinia'
import { computed } from 'vue'

/** The signed-in user's effective scopes. The session gate loads them before any page renders. */
export const useCurrentUserAccessStore = defineStore('currentUserAccessStore', () => {
    const scopes = useAdminScopes()
    const effectiveScopeSet = computed(() => new Set(scopes.value))

    function hasScope(scope: string): boolean {
        return effectiveScopeSet.value.has(scope)
    }

    return { effectiveScopeSet, hasScope }
})
