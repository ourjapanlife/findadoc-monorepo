import { gql } from 'graphql-request'
import type { Facility } from '@findadoc/graphql'
import { graphQLClientRequestWithRetry, publicReadRequest } from '@findadoc/web-base/utils/graphql'
import { facilitySelection } from '@findadoc/web-base/utils/graphqlSelection'

const PUBLIC_REQUEST_OPTIONS = {
    skipAuth: true,
    retryAmount: 2,
    requestTimeoutInMilliseconds: 1500,
    abortAfterMs: 10000
}

const clinicFacilityQuery = gql`
    query ClinicFacility($id: ID!) {
        facility(id: $id) {
            ${facilitySelection}
        }
    }
`

/**
 * One facility from the public API, for its contact details and its clinic page link.
 * Null when it is missing or the request failed.
 */
export async function fetchClinicFacility(id: string): Promise<Facility | null> {
    const response = await graphQLClientRequestWithRetry<{ facility?: Facility | null }>(
        publicReadRequest(),
        clinicFacilityQuery,
        { id },
        PUBLIC_REQUEST_OPTIONS
    )

    const facility = response.data?.facility
    if (response.hasErrors || !facility) {
        return null
    }

    return facility
}
