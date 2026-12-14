import { gql } from 'graphql-request'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'
import { facilitySelection } from '@findadoc/web-base/utils/graphqlSelection'
import type { Facility } from '@findadoc/graphql'
import { ErrorCode, type ServerResponse } from '@findadoc/web-base/typedefs/serverResponse'

export type ExistingFacilityMatch = {
    id: string
    nameEn: string
    nameJa: string
    prefectureEn: string
    cityEn: string
    /** Kanji names, for Japanese and Chinese pages. Empty when the address has none. */
    prefectureJa?: string
    cityJa?: string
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
                prefectureJa?: string | null
                cityJa?: string | null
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

export type FacilityMatchingMapsUrlResponse = {
    facilityMatchingMapsUrl?: FacilityByPlaceIdResponse['facilityByGooglePlaceId']
}

/** The API would not check the link because this connection used its lookup budget. */
export class FacilityMatchCheckLimitedError extends Error {
    constructor() {
        super('The existing-clinic check is rate-limited')
        this.name = 'FacilityMatchCheckLimitedError'
    }
}

/**
 * The clinic this Maps link already is, after the link is normalized. Throws
 * FacilityMatchCheckLimitedError when the API refused the check, which is not the same as no match.
 */
export async function fetchFacilityMatchingMapsUrl(url: string): Promise<ExistingFacilityMatch | null> {
    const response = await graphQLClientRequestWithRetry<FacilityMatchingMapsUrlResponse>(
        gqlClient.request.bind(gqlClient),
        facilityMatchingMapsUrlQuery,
        { url },
        { skipAuth: true, retryAmount: 1, requestTimeoutInMilliseconds: 8000, abortAfterMs: 12000 }
    )

    return facilityMatchFromResponse(response)
}

/** The match in a facilityMatchingMapsUrl response. A rate-limit refusal throws instead of reading as no match. */
export function facilityMatchFromResponse(
    response: ServerResponse<FacilityMatchingMapsUrlResponse | undefined>
): ExistingFacilityMatch | null {
    if ((response.errors ?? []).some(error => error.code === ErrorCode.TOO_MANY_REQUESTS)) {
        throw new FacilityMatchCheckLimitedError()
    }
    return matchFromFacility(response.hasErrors ? null : response.data?.facilityMatchingMapsUrl)
}

/** The match shape for a facility the browser already holds, such as one from the /search directory. */
export function existingFacilityFromDirectory(facility: Facility): ExistingFacilityMatch {
    return {
        id: facility.id,
        nameEn: facility.nameEn,
        nameJa: facility.nameJa,
        prefectureEn: facility.contact?.address?.prefectureEn ?? '',
        cityEn: facility.contact?.address?.cityEn ?? '',
        prefectureJa: facility.contact?.address?.prefectureJa ?? '',
        cityJa: facility.contact?.address?.cityJa ?? '',
        googleMapsUrl: facility.contact?.googleMapsUrl ?? '',
        mapLatitude: facility.mapLatitude ?? null,
        mapLongitude: facility.mapLongitude ?? null,
        googlePlaceId: facility.googlePlaceId ?? null,
        online: facility.online === true
    }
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
        prefectureJa: facility.contact?.address?.prefectureJa ?? '',
        cityJa: facility.contact?.address?.cityJa ?? '',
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
