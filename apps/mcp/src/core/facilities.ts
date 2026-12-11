import { gql } from 'graphql-request'
import type {
    Contact,
    Facility as GqlFacility,
    PhysicalAddress
} from '@findadoc/graphql'
import { gqlClient } from '../graphql.js'
import { isNotFound } from './upstreamError.js'

// Shared GraphQL logic for facilities. Used by both the MCP tools and the REST
// routes so the queries are defined once.
//
// `FacilitySearchFilters` filters by prefecture, spoken language, and specialty
// on the API. There is no city filter: results carry `cityEn` and `cityJa` so a
// client can narrow within a prefecture.

const SEARCH_FACILITIES = gql`
    query SearchFacilities($filters: FacilitySearchFilters!) {
        facilities(filters: $filters) {
            id
            nameEn
            nameJa
            contact {
                phone
                website
                address {
                    postalCode
                    prefectureEn
                    cityEn
                    cityJa
                    addressLine1En
                    addressLine2En
                }
            }
            supportedLanguages
            healthcareProfessionalIds
            verificationStatus
        }
        facilitiesTotalCount(filters: $filters)
    }
`

const GET_FACILITY = gql`
    query GetFacility($id: ID!) {
        facility(id: $id) {
            id
            nameEn
            nameJa
            contact {
                phone
                email
                website
                googleMapsUrl
                address {
                    postalCode
                    prefectureEn
                    cityEn
                    addressLine1En
                    addressLine2En
                    prefectureJa
                    cityJa
                    addressLine1Ja
                    addressLine2Ja
                }
            }
            mapLatitude
            mapLongitude
            healthcareProfessionalIds
            paymentOptions {
                paymentType
                paymentBrands
            }
            japaneseInsurance
            supportedLanguages
            openingHours {
                day
                opens
                closes
            }
            additionalInfoEn
            additionalInfoJa
            verificationStatus
        }
    }
`

// Shapes returned by the queries above: the subsets of the generated `Facility`
// type that each selection set actually requests. Field names and value types
// stay in sync with the schema via `pnpm generate`.
export type FacilitySummary = Pick<
    GqlFacility,
    'id' | 'nameEn' | 'nameJa' | 'supportedLanguages' | 'healthcareProfessionalIds' | 'verificationStatus'
> & {
    contact: Pick<Contact, 'phone' | 'website'> & {
        address?: Pick<
            PhysicalAddress,
            'postalCode' | 'prefectureEn' | 'cityEn' | 'cityJa' | 'addressLine1En' | 'addressLine2En'
        > | null
    }
}

export type Facility = Pick<
    GqlFacility,
    | 'id'
    | 'nameEn'
    | 'nameJa'
    | 'contact'
    | 'mapLatitude'
    | 'mapLongitude'
    | 'healthcareProfessionalIds'
    | 'paymentOptions'
    | 'japaneseInsurance'
    | 'supportedLanguages'
    | 'openingHours'
    | 'additionalInfoEn'
    | 'additionalInfoJa'
    | 'verificationStatus'
>

export interface SearchFacilitiesParams {
    limit?: number
    offset?: number
    nameEn?: string
    nameJa?: string
    healthcareProfessionalName?: string
    prefecture?: string
    spokenLanguages?: string[]
    specialties?: string[]
}

export interface SearchFacilitiesResult {
    totalCount: number
    results: FacilitySummary[]
}

export async function searchFacilities(params: SearchFacilitiesParams): Promise<SearchFacilitiesResult> {
    const filters: Record<string, unknown> = {
        limit: params.limit ?? 10,
        offset: params.offset ?? 0
    }

    if (params.nameEn) { filters.nameEn = params.nameEn }
    if (params.nameJa) { filters.nameJa = params.nameJa }
    if (params.healthcareProfessionalName) { filters.healthcareProfessionalName = params.healthcareProfessionalName }
    if (params.prefecture) { filters.prefecture = params.prefecture }
    if (params.spokenLanguages?.length) { filters.spokenLanguages = params.spokenLanguages }
    if (params.specialties?.length) { filters.specialties = params.specialties }

    const data = await gqlClient.request<{
        facilities: FacilitySummary[]
        facilitiesTotalCount: number
    }>(SEARCH_FACILITIES, { filters })

    return {
        totalCount: data.facilitiesTotalCount,
        results: data.facilities
    }
}

/** The facility, or null when the API has no public facility with that id. */
export async function getFacility(id: string): Promise<Facility | null> {
    try {
        const data = await gqlClient.request<{ facility: Facility | null }>(GET_FACILITY, { id })

        return data.facility
    } catch (error) {
        if (isNotFound(error)) { return null }
        throw error
    }
}
