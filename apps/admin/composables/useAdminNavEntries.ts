import { graphqlEndpoint, LOCAL_GRAPHQL_URL } from '@findadoc/web-base/utils/graphqlEndpoint'
import { adminNavEntries, siteOrigin } from '~/utils/adminAccess'

/** The menu for the signed-in user's scopes. On the local API it links to the local site. */
export function useAdminNavEntries() {
    const scopes = useAdminScopes()
    return computed(() => adminNavEntries(scopes.value, siteOrigin(graphqlEndpoint() === LOCAL_GRAPHQL_URL)))
}
