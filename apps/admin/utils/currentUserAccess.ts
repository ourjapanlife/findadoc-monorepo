import { gql } from 'graphql-request'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'

const currentUserAccessQuery = gql`
    query AdminCurrentUserAccess {
        currentUserAccess {
            effectiveScopes
        }
    }
`

type CurrentUserAccessResult = { currentUserAccess: { effectiveScopes: string[] } | null }

/** The signed-in user's effective scopes, or null when the API did not answer. */
export async function fetchEffectiveScopes(): Promise<string[] | null> {
    const response = await graphQLClientRequestWithRetry<CurrentUserAccessResult>(
        gqlClient.request.bind(gqlClient),
        currentUserAccessQuery,
        {},
        { retryAmount: 1, abortAfterMs: 10000 }
    )
    const access = response.data.currentUserAccess
    if (response.hasErrors || access === null || access === undefined) {
        return null
    }

    return access.effectiveScopes
}
