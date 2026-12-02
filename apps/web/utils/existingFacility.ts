import { gql } from 'graphql-request'
import { gqlClient, graphQLClientRequestWithRetry } from './graphql'
import { facilitySelection } from './graphqlSelection'

export type ExistingFacilityMatch = {
    id: string
    nameEn: string
    nameJa: string
    prefectureEn: string
    cityEn: string
    googleMapsUrl: string
    mapLatitude: number | null
    mapLongitude: number | null
    googlePlaceId?: string | null
    online?: boolean
}

const facilityByGooglePlaceIdQuery = gql`
    query FacilityByGooglePlaceId($placeId: String!) {
        facilityByGooglePlaceId(placeId: $placeId) {
            ${facilitySelection}
        }
    }
`

type FacilityByPlaceIdResponse = {
    facilityByGooglePlaceId?: {
        id: string
        nameEn: string
        nameJa: string
        online?: boolean | null
        mapLatitude?: number | null
        mapLongitude?: number | null
        googlePlaceId?: string | null
        contact?: {
            googleMapsUrl?: string | null
            address?: {
                prefectureEn?: string | null
                cityEn?: string | null
            } | null
        } | null
    } | null
}

const facilityMatchingMapsUrlQuery = gql`
    query FacilityMatchingMapsUrl($url: String!) {
        facilityMatchingMapsUrl(url: $url) {
            ${facilitySelection}
        }
    }
`

type FacilityMatchingMapsUrlResponse = {
    facilityMatchingMapsUrl?: FacilityByPlaceIdResponse['facilityByGooglePlaceId']
}

/** The clinic this Maps link already is, after the link is normalized. */
export async function fetchFacilityMatchingMapsUrl(url: string): Promise<ExistingFacilityMatch | null> {
    const response = await graphQLClientRequestWithRetry<FacilityMatchingMapsUrlResponse>(
        gqlClient.request.bind(gqlClient),
        facilityMatchingMapsUrlQuery,
        { url },
        { skipAuth: true, retryAmount: 1, requestTimeoutInMilliseconds: 8000, abortAfterMs: 12000 }
    )

    return matchFromFacility(response.hasErrors ? null : response.data?.facilityMatchingMapsUrl)
}

function matchFromFacility(
    facility: FacilityByPlaceIdResponse['facilityByGooglePlaceId'] | null | undefined
): ExistingFacilityMatch | null {
    if (!facility) return null
    return {
        id: facility.id,
        nameEn: facility.nameEn,
        nameJa: facility.nameJa,
        prefectureEn: facility.contact?.address?.prefectureEn ?? '',
        cityEn: facility.contact?.address?.cityEn ?? '',
        googleMapsUrl: facility.contact?.googleMapsUrl ?? '',
        mapLatitude: facility.mapLatitude ?? null,
        mapLongitude: facility.mapLongitude ?? null,
        googlePlaceId: facility.googlePlaceId ?? null,
        online: facility.online === true
    }
}

/** The published clinic that already stores this Google place id. */
export async function fetchFacilityByGooglePlaceId(placeId: string): Promise<ExistingFacilityMatch | null> {
    const response = await graphQLClientRequestWithRetry<FacilityByPlaceIdResponse>(
        gqlClient.request.bind(gqlClient),
        facilityByGooglePlaceIdQuery,
        { placeId },
        { skipAuth: true, retryAmount: 1, requestTimeoutInMilliseconds: 4000, abortAfterMs: 8000 }
    )

    return matchFromFacility(response.hasErrors ? null : response.data?.facilityByGooglePlaceId)
}

const directoryFacilitySearchQuery = gql`
    query DirectoryFacilitySearch($filters: FacilitySearchFilters!) {
        facilities(filters: $filters) {
            ${facilitySelection}
        }
    }
`

type DirectoryFacilitySearchResponse = {
    facilities?: FacilityByPlaceIdResponse['facilityByGooglePlaceId'][]
}

/** How many directory facilities the public "Add a doctor" form suggests at once. */
export const DIRECTORY_FACILITY_SUGGESTION_LIMIT = 8

/**
 * Directory facilities whose English or Japanese name matches the text, for the public
 * "Add a doctor" form. Signed out, so only facilities the public search shows come back.
 */
export async function searchDirectoryFacilities(text: string): Promise<ExistingFacilityMatch[]> {
    const response = await graphQLClientRequestWithRetry<DirectoryFacilitySearchResponse>(
        gqlClient.request.bind(gqlClient),
        directoryFacilitySearchQuery,
        { filters: { query: text.trim(), offset: 0, limit: DIRECTORY_FACILITY_SUGGESTION_LIMIT } },
        { skipAuth: true, retryAmount: 1, requestTimeoutInMilliseconds: 6000, abortAfterMs: 10000 }
    )

    if (response.hasErrors) return []
    return (response.data?.facilities ?? [])
        .map(facility => matchFromFacility(facility))
        .filter((facility): facility is ExistingFacilityMatch => facility !== null)
}
