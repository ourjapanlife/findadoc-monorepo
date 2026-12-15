import { gql } from 'graphql-request'
import type { BookingClinic } from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'

export type ClinicAccount = Pick<BookingClinic, 'facilityId' | 'clinicName'>

const clinicAccountsQuery = gql`
    query AdminClinicAccounts {
        bookingClinics {
            facilityId
            clinicName
        }
    }
`

/** Every clinic that has a booking account, for the admin picker. Null when the API refused. */
export async function fetchClinicAccounts(): Promise<ClinicAccount[] | null> {
    const response = await graphQLClientRequestWithRetry<{ bookingClinics: ClinicAccount[] | null }>(
        gqlClient.request.bind(gqlClient),
        clinicAccountsQuery,
        {},
        { retryAmount: 1, abortAfterMs: 10000 }
    )
    return response.hasErrors ? null : response.data?.bookingClinics ?? []
}
