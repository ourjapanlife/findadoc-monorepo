import { gql } from 'graphql-request'
import type { BookingForm } from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry, initializeGqlClient } from '@findadoc/web-base/utils/graphql'
import { isLocalRequestHost } from '@findadoc/web-base/utils/booking/bookUrl'
import { CLINICS_LOCAL_ORIGIN, CLINICS_ORIGIN } from '@findadoc/web-base/utils/site'

const bookingTargetQuery = gql`
  query ClinicHostBookingTarget($clinicSiteId: ID!) {
    bookingForm(clinicSiteId: $clinicSiteId) {
      facilityId
      clinicSiteId
    }
  }
`

/**
 * The ids a clinic hostname's `/book` and `/dashboard` bounce to, from the clinic's slug.
 * Null when the API does not know the clinic or the request failed.
 */
export async function fetchClinicHostTarget(
    slug: string
): Promise<Pick<BookingForm, 'facilityId' | 'clinicSiteId'> | null> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{
        bookingForm: Pick<BookingForm, 'facilityId' | 'clinicSiteId'> | null
    }>(
        gqlClient.request.bind(gqlClient),
        bookingTargetQuery,
        { clinicSiteId: slug },
        { skipAuth: true, retryAmount: 1, abortAfterMs: 8000 }
    )
    return response.hasErrors ? null : response.data.bookingForm ?? null
}

/**
 * The clinic dashboard in Find a Doc for Clinics: one clinic's page, or the clinic picker without
 * an id. A local site links to the local clinics app.
 */
export function findadocClinicDashboardUrl(facilityId?: string | null, requestHost?: string | null): string {
    const origin = isLocalRequestHost(requestHost) ? CLINICS_LOCAL_ORIGIN : CLINICS_ORIGIN
    return facilityId === null || facilityId === undefined || facilityId === ''
        ? `${origin}/`
        : `${origin}/${encodeURIComponent(facilityId)}`
}
