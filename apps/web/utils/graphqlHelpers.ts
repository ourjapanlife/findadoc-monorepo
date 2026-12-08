import { gql } from 'graphql-request'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'
import type { HealthcareProfessional,
    HealthcareProfessionalSearchFilters,
    Facility,
    FacilitySearchFilters,
    Submission,
    SubmissionSearchFilters } from '@findadoc/graphql'
import {
    facilitySelection,
    professionalSelection,
    submissionSelection
} from '@findadoc/web-base/utils/graphqlSelection'

/**
 * One page and the total. A fetcher throws when the server refused or never answered, so a
 * list shows an error with Retry and a picker says the search failed, never "no match".
 */
export interface ListWithCount<T> {
    filteredSearchResults: T[]
    totalCount: number
}

/**
 * Fetches a paginated list of healthcare professionals along with their total count.
 * It uses the generic `graphQLClientRequestWithRetry` function, providing a specific
 * type for the response that includes both the list and the total count.
 *
 * @param filters An object containing search and pagination filters.
 * @returns A Promise that resolves to an object containing an array
 * of healthcare professionals (`filteredSearchResults`) and the total count.
 */
export async function fetchHealthcareProfessionalsWithCount(
    filters: HealthcareProfessionalSearchFilters
): Promise<ListWithCount<HealthcareProfessional>> {
    try {
        // We define the expected type of the GraphQL response here:
        // an object containing the list of professionals and the total count.
        const response = await graphQLClientRequestWithRetry<
            { healthcareProfessionals: HealthcareProfessional[], healthcareProfessionalsTotalCount: number }
        >(
            gqlClient.request.bind(gqlClient),
            healthcareProfessionalsAndCountGqlQuery,
            {
                listFilters: filters,
                countFilters: { ...filters, limit: undefined, offset: undefined }
            },
            { retryAmount: 1, abortAfterMs: 15000 }
        )

        // A failed request is not an empty directory: the caller shows an error, not "no match".
        if (response.hasErrors) {
            throw new Error('The healthcare professionals request failed.')
        }

        // Extract the list of professionals and the total count from the response data.
        const filteredSearchResults = response.data?.healthcareProfessionals ?? []
        const totalCount = response.data?.healthcareProfessionalsTotalCount ?? 0

        return { filteredSearchResults, totalCount }
    } catch (error) {
        console.error(`Error retrieving healthcare professionals: ${JSON.stringify(error)}`)
        throw new Error('Failed to retrieve healthcare professional data.', { cause: error })
    }
}

/**
 * Fetches a paginated list of facilities along with their total count.
 * This function follows the same pattern as the healthcare professionals fetcher.
 */
export async function fetchFacilitiesWithCount(
    filters: FacilitySearchFilters
): Promise<ListWithCount<Facility>> {
    try {
        // Object containthe list of facility and the total count.
        const response = await graphQLClientRequestWithRetry<
            { facilities: Facility[], facilitiesTotalCount: number }
        >(
            gqlClient.request.bind(gqlClient),
            facilitiesAndCountGqlQuery,
            {
                listFilters: filters,
                countFilters: { ...filters, limit: undefined, offset: undefined }
            },
            { retryAmount: 1, abortAfterMs: 15000 }
        )

        if (response.hasErrors) {
            throw new Error('The facilities request failed.')
        }

        const filteredSearchResults = response.data?.facilities ?? []
        const totalCount = response.data?.facilitiesTotalCount ?? 0

        return { filteredSearchResults, totalCount }
    } catch (error) {
        console.error(`Error retrieving facilities with count: ${JSON.stringify(error)}`)
        throw new Error('Failed to retrieve facility data.', { cause: error })
    }
}

/**
 * Loads one facility by id. An edit form opened by a link or a reload has only the first
 * page in memory, so a facility outside it would otherwise open as an empty form.
 * Returns undefined when the id does not exist.
 */
export async function fetchFacilityById(id: string): Promise<Facility | undefined> {
    const response = await graphQLClientRequestWithRetry<{ facility: Facility | null }>(
        gqlClient.request.bind(gqlClient),
        facilityByIdGqlQuery,
        { id },
        { retryAmount: 1, abortAfterMs: 15000 }
    )
    if (response.errors?.length) {
        throw new Error('Failed to retrieve facility data.')
    }
    return response.data?.facility ?? undefined
}

/** Loads one healthcare professional by id, for the same reason as `fetchFacilityById`. */
export async function fetchHealthcareProfessionalById(id: string): Promise<HealthcareProfessional | undefined> {
    const response = await graphQLClientRequestWithRetry<{ healthcareProfessional: HealthcareProfessional | null }>(
        gqlClient.request.bind(gqlClient),
        healthcareProfessionalByIdGqlQuery,
        { id },
        { retryAmount: 1, abortAfterMs: 15000 }
    )
    if (response.errors?.length) {
        throw new Error('Failed to retrieve healthcare professional data.')
    }
    return response.data?.healthcareProfessional ?? undefined
}

/**
 * Fetches a paginated list of submissions along with their total count.
 * This function is used to retrieve data from the submission service.
 */
export async function fetchSubmissionsWithCount(
    filters: SubmissionSearchFilters
): Promise<ListWithCount<Submission>> {
    try {
        const response = await graphQLClientRequestWithRetry<
            { submissions: Submission[], submissionsTotalCount: number }
        >(
            gqlClient.request.bind(gqlClient),
            fetchSubmissionsAndCountGqlQuery,
            {
                listFilters: filters,
                countFilters: { ...filters, limit: undefined, offset: undefined }
            },
            { retryAmount: 1, abortAfterMs: 15000 }
        )

        if (response.hasErrors) {
            throw new Error('The submissions request failed.')
        }

        const filteredSearchResults = response.data?.submissions ?? []
        const totalCount = response.data?.submissionsTotalCount ?? 0

        return { filteredSearchResults, totalCount }
    } catch (error) {
        console.error(`Error retrieving submissions with count: ${JSON.stringify(error)}`)
        throw new Error('Failed to retrieve submission data.', { cause: error })
    }
}

const healthcareProfessionalsAndCountGqlQuery = gql`
    query HealthcareProfessionalsAndCount(
        $listFilters: HealthcareProfessionalSearchFilters!
        $countFilters: HealthcareProfessionalSearchFilters!
    ) {
        healthcareProfessionals(filters: $listFilters) {
            ${professionalSelection}
        }
        healthcareProfessionalsTotalCount(filters: $countFilters)
    }
`

export const facilitiesAndCountGqlQuery = gql`
    query FacilitiesAndCount(
        $listFilters: FacilitySearchFilters!
        $countFilters: FacilitySearchFilters!
    ) {
        facilities(filters: $listFilters) {
            ${facilitySelection}
        }
        facilitiesTotalCount(filters: $countFilters)
    }
`

const facilityByIdGqlQuery = gql`
    query FacilityById($id: ID!) {
        facility(id: $id) {
            ${facilitySelection}
        }
    }
`

const healthcareProfessionalByIdGqlQuery = gql`
    query HealthcareProfessionalById($id: ID!) {
        healthcareProfessional(id: $id) {
            ${professionalSelection}
        }
    }
`

const fetchSubmissionsAndCountGqlQuery = gql`
    query SubmissionsAndCount(
        $listFilters: SubmissionSearchFilters!,
        $countFilters: SubmissionSearchFilters!
    ) {
        submissions(filters: $listFilters) {
            ${submissionSelection}
        }
        submissionsTotalCount(filters: $countFilters)
    }
`
