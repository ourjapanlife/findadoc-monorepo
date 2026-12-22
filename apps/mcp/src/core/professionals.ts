import { gql } from 'graphql-request'
import type { HealthcareProfessional as GqlHealthcareProfessional } from '@findadoc/graphql'
import { gqlClient } from '../graphql.js'
import { isNotFound } from './upstreamError.js'

// Shared GraphQL logic for healthcare professionals. Both the MCP tools
// (src/tools/*) and the REST routes (src/rest.ts) call these functions so the
// queries live in exactly one place.

const PROFESSIONAL_FIELDS = gql`
    fragment ProfessionalFields on HealthcareProfessional {
        id
        names {
            firstName
            middleName
            lastName
            locale
        }
        spokenLanguages
        degrees
        specialties
        facilityIds
        additionalInfoForPatients
    }
`

const SEARCH_HEALTHCARE_PROFESSIONALS = gql`
    query SearchHealthcareProfessionals($filters: HealthcareProfessionalSearchFilters!) {
        healthcareProfessionals(filters: $filters) {
            ...ProfessionalFields
        }
        healthcareProfessionalsTotalCount(filters: $filters)
    }
    ${PROFESSIONAL_FIELDS}
`

const GET_HEALTHCARE_PROFESSIONAL = gql`
    query GetHealthcareProfessional($id: ID!) {
        healthcareProfessional(id: $id) {
            ...ProfessionalFields
        }
    }
    ${PROFESSIONAL_FIELDS}
`

// Shape returned by the queries above: the subset of the generated
// `HealthcareProfessional` type that our selection set actually requests.
export type HealthcareProfessional = Pick<
    GqlHealthcareProfessional,
    | 'id'
    | 'names'
    | 'spokenLanguages'
    | 'degrees'
    | 'specialties'
    | 'facilityIds'
    | 'additionalInfoForPatients'
>

export interface SearchProfessionalsParams {
    limit?: number
    offset?: number
    spokenLanguages?: string[]
    specialties?: string[]
    degrees?: string[]
}

export interface SearchProfessionalsResult {
    totalCount: number
    results: HealthcareProfessional[]
}

export async function searchHealthcareProfessionals(
    params: SearchProfessionalsParams
): Promise<SearchProfessionalsResult> {
    const filters: Record<string, unknown> = {
        limit: params.limit ?? 10,
        offset: params.offset ?? 0
    }

    if (params.spokenLanguages?.length) { filters.spokenLanguages = params.spokenLanguages }
    if (params.specialties?.length) { filters.specialties = params.specialties }
    if (params.degrees?.length) { filters.degrees = params.degrees }

    const data = await gqlClient.request<{
        healthcareProfessionals: HealthcareProfessional[]
        healthcareProfessionalsTotalCount: number
    }>(SEARCH_HEALTHCARE_PROFESSIONALS, { filters })

    return {
        totalCount: data.healthcareProfessionalsTotalCount,
        results: data.healthcareProfessionals
    }
}

/** The professional, or null when the API has no public professional with that id. */
export async function getHealthcareProfessional(id: string): Promise<HealthcareProfessional | null> {
    try {
        const data = await gqlClient.request<{ healthcareProfessional: HealthcareProfessional | null }>(
            GET_HEALTHCARE_PROFESSIONAL,
            { id }
        )

        return data.healthcareProfessional
    } catch (error) {
        if (isNotFound(error)) { return null }
        throw error
    }
}
