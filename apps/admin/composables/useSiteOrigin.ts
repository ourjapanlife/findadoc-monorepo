import { graphqlEndpoint, LOCAL_GRAPHQL_URL } from '@findadoc/web-base/utils/graphqlEndpoint'
import { siteOrigin } from '~/utils/adminAccess'

/** The public site's origin: the local site when this app runs on the local API. */
export function useSiteOrigin(): string {
    return siteOrigin(graphqlEndpoint() === LOCAL_GRAPHQL_URL)
}
