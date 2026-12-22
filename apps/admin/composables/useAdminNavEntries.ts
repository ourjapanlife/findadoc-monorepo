import { adminNavEntries } from '~/utils/adminAccess'

/** The menu for the signed-in user's scopes. */
export function useAdminNavEntries() {
    const scopes = useAdminScopes()
    return computed(() => adminNavEntries(scopes.value))
}
