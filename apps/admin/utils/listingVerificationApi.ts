import { gql } from 'graphql-request'
import {
    ListingChangeRequestStatus,
    type DecideListingChangeRequestInput,
    type DecideListingClaimInput,
    type DecideProfessionalLicenseInput,
    type Facility,
    type HealthcareProfessional,
    type ListingChangeRequest,
    type ListingClaimReview,
    type ListingClaimStatus,
    type ProfessionalLicenseCheck
} from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'
import { facilitySelection, professionalSelection } from '@findadoc/web-base/utils/graphqlSelection'

/**
 * Requests for the verification queues. Moderators and admins hold `write:listing_claims`; the API
 * refuses everyone else (apps/server/docs/listing-claims.md).
 */

/** An answer, or the API's error code when it refused or did not answer. */
export type VerificationResult<T> = { ok: true, data: T } | { ok: false, code: string | undefined }

const READ = { retryAmount: 1, abortAfterMs: 10000 }
const WRITE = { retryAmount: 0, abortAfterMs: 10000 }

async function request<T>(
    document: string,
    variables: Record<string, unknown>,
    options: typeof READ
): Promise<VerificationResult<T>> {
    const response = await graphQLClientRequestWithRetry<T>(
        gqlClient.request.bind(gqlClient),
        document,
        variables,
        options
    )
    if (response.hasErrors || response.data === undefined || response.data === null) {
        return { ok: false, code: response.errors?.[0]?.code }
    }
    return { ok: true, data: response.data }
}

const CLAIM_REVIEW_FIELDS = `
    claim {
        id
        facilityId
        facilityNameEn
        facilityNameJa
        facilityPhone
        status
        claimantName
        claimantTitle
        attested
        emailDomainMatched
        contactVerified
        contactCodeAttemptsLeft
        contactCodeEmailedAt
        documentKind
        hasDocument
        submittedAt
        decidedAt
        decisionNote
        createdDate
    }
    email
    facilityWebsite
    callCodeActive
`

const CHANGE_REQUEST_FIELDS = `
    id
    facilityId
    professionalId
    changes
    status
    decidedAt
    decisionNote
    createdDate
`

const LICENSE_CHECK_FIELDS = `
    accountId
    professionalId
    names {
        firstName
        middleName
        lastName
        locale
    }
    registrationNumber
    registrationYear
    invitedByFacilityId
    submittedAt
`

const listingClaimsQuery = gql`
    query AdminListingClaims($status: ListingClaimStatus!) {
        listingClaims(status: $status) {
            ${CLAIM_REVIEW_FIELDS}
        }
    }
`

const listingClaimReviewQuery = gql`
    query AdminListingClaimReview($claimId: ID!) {
        listingClaimReview(claimId: $claimId) {
            ${CLAIM_REVIEW_FIELDS}
        }
    }
`

const listingClaimDocumentUrlQuery = gql`
    query AdminListingClaimDocumentUrl($claimId: ID!) {
        listingClaimDocumentUrl(claimId: $claimId)
    }
`

const startListingClaimCallMutation = gql`
    mutation AdminStartListingClaimCall($claimId: ID!) {
        startListingClaimCall(claimId: $claimId)
    }
`

const decideListingClaimMutation = gql`
    mutation AdminDecideListingClaim($input: DecideListingClaimInput!) {
        decideListingClaim(input: $input) {
            ${CLAIM_REVIEW_FIELDS}
        }
    }
`

const listingChangeRequestsQuery = gql`
    query AdminListingChangeRequests($status: ListingChangeRequestStatus!) {
        listingChangeRequests(status: $status) {
            ${CHANGE_REQUEST_FIELDS}
        }
    }
`

const decideListingChangeRequestMutation = gql`
    mutation AdminDecideListingChangeRequest($input: DecideListingChangeRequestInput!) {
        decideListingChangeRequest(input: $input) {
            ${CHANGE_REQUEST_FIELDS}
        }
    }
`

const professionalLicenseChecksQuery = gql`
    query AdminProfessionalLicenseChecks {
        professionalLicenseChecks {
            ${LICENSE_CHECK_FIELDS}
        }
    }
`

const decideProfessionalLicenseMutation = gql`
    mutation AdminDecideProfessionalLicense($input: DecideProfessionalLicenseInput!) {
        decideProfessionalLicense(input: $input) {
            accountId
        }
    }
`

const verificationCountsQuery = gql`
    query AdminVerificationCounts {
        listingClaims(status: PENDING) {
            claim {
                id
            }
        }
        listingChangeRequests(status: PENDING) {
            id
        }
        professionalLicenseChecks {
            accountId
        }
    }
`

export function fetchListingClaims(status: ListingClaimStatus): Promise<VerificationResult<ListingClaimReview[]>> {
    return request<{ listingClaims: ListingClaimReview[] }>(listingClaimsQuery, { status }, READ)
        .then(result => result.ok ? { ok: true, data: result.data.listingClaims } : result)
}

/** One claim. Null data when there is no claim with that id. */
export function fetchListingClaimReview(claimId: string): Promise<VerificationResult<ListingClaimReview | null>> {
    return request<{ listingClaimReview: ListingClaimReview | null }>(listingClaimReviewQuery, { claimId }, READ)
        .then(result => result.ok ? { ok: true, data: result.data.listingClaimReview } : result)
}

/** A 5-minute link to the claim's document. Null data when the claim has none. */
export function fetchListingClaimDocumentUrl(claimId: string): Promise<VerificationResult<string | null>> {
    return request<{ listingClaimDocumentUrl: string | null }>(listingClaimDocumentUrlQuery, { claimId }, WRITE)
        .then(result => result.ok ? { ok: true, data: result.data.listingClaimDocumentUrl } : result)
}

/** A new 6-digit code to read out on the clinic's listed phone. It replaces any earlier code. */
export function startListingClaimCall(claimId: string): Promise<VerificationResult<string>> {
    return request<{ startListingClaimCall: string }>(startListingClaimCallMutation, { claimId }, WRITE)
        .then(result => result.ok ? { ok: true, data: result.data.startListingClaimCall } : result)
}

export function decideListingClaim(input: DecideListingClaimInput): Promise<VerificationResult<ListingClaimReview>> {
    return request<{ decideListingClaim: ListingClaimReview }>(decideListingClaimMutation, { input }, WRITE)
        .then(result => result.ok ? { ok: true, data: result.data.decideListingClaim } : result)
}

/** Owner and doctor changes waiting for a moderator, oldest first. */
export function fetchPendingChangeRequests(): Promise<VerificationResult<ListingChangeRequest[]>> {
    return request<{ listingChangeRequests: ListingChangeRequest[] }>(
        listingChangeRequestsQuery,
        { status: ListingChangeRequestStatus.Pending },
        READ
    ).then(result => result.ok ? { ok: true, data: result.data.listingChangeRequests } : result)
}

export function decideListingChangeRequest(
    input: DecideListingChangeRequestInput
): Promise<VerificationResult<ListingChangeRequest>> {
    return request<{ decideListingChangeRequest: ListingChangeRequest }>(
        decideListingChangeRequestMutation,
        { input },
        WRITE
    ).then(result => result.ok ? { ok: true, data: result.data.decideListingChangeRequest } : result)
}

/** Doctor license numbers waiting for a moderator, oldest first. */
export function fetchProfessionalLicenseChecks(): Promise<VerificationResult<ProfessionalLicenseCheck[]>> {
    return request<{ professionalLicenseChecks: ProfessionalLicenseCheck[] }>(professionalLicenseChecksQuery, {}, READ)
        .then(result => result.ok ? { ok: true, data: result.data.professionalLicenseChecks } : result)
}

export function decideProfessionalLicense(
    input: DecideProfessionalLicenseInput
): Promise<VerificationResult<Pick<ProfessionalLicenseCheck, 'accountId'>>> {
    return request<{ decideProfessionalLicense: Pick<ProfessionalLicenseCheck, 'accountId'> }>(
        decideProfessionalLicenseMutation,
        { input },
        WRITE
    ).then(result => result.ok ? { ok: true, data: result.data.decideProfessionalLicense } : result)
}

export type VerificationCounts = { claims: number, changeRequests: number, licenseChecks: number }

/** How many items wait in each queue, for the tab badges. */
export async function fetchVerificationCounts(): Promise<VerificationCounts | null> {
    const result = await request<{
        listingClaims: unknown[]
        listingChangeRequests: unknown[]
        professionalLicenseChecks: unknown[]
    }>(verificationCountsQuery, {}, READ)
    if (!result.ok) {
        return null
    }
    return {
        claims: result.data.listingClaims.length,
        changeRequests: result.data.listingChangeRequests.length,
        licenseChecks: result.data.professionalLicenseChecks.length
    }
}

/** One request carries at most this many records. */
const RECORDS_PER_REQUEST = 50

/** `r0: facility(id: $id0) { ... }`, one alias per id. The ids are bound variables, never pasted in. */
function recordsQuery(field: 'facility' | 'healthcareProfessional', selection: string, count: number): string {
    const variables = Array.from({ length: count }, (_, index) => `$id${index}: ID!`).join(', ')
    const fields = Array.from(
        { length: count },
        (_, index) => `r${index}: ${field}(id: $id${index}) { ${selection} }`
    ).join('\n')
    return `query VerificationRecords(${variables}) {\n${fields}\n}`
}

/** These records by id. A record that is gone, or a chunk that failed, is left out. */
async function fetchRecords<T extends { id: string }>(
    field: 'facility' | 'healthcareProfessional',
    selection: string,
    ids: readonly string[]
): Promise<Record<string, T>> {
    const unique = [...new Set(ids)].filter(id => id !== '')
    const records: Record<string, T> = {}
    for (let start = 0; start < unique.length; start += RECORDS_PER_REQUEST) {
        const chunk = unique.slice(start, start + RECORDS_PER_REQUEST)
        const variables = Object.fromEntries(chunk.map((id, index) => [`id${index}`, id]))
        const result = await request<Record<string, T | null>>(recordsQuery(field, selection, chunk.length), variables, READ)
        if (!result.ok) {
            continue
        }
        for (const record of Object.values(result.data)) {
            if (record) {
                records[record.id] = record
            }
        }
    }
    return records
}

/** The clinics as the listing has them now: the before side of a change, and a license's inviting clinic. */
export function fetchFacilitiesById(ids: readonly string[]): Promise<Record<string, Facility>> {
    return fetchRecords<Facility>('facility', facilitySelection, ids)
}

/** The doctors as their profile has them now: the before side of a name change. */
export function fetchProfessionalsById(ids: readonly string[]): Promise<Record<string, HealthcareProfessional>> {
    return fetchRecords<HealthcareProfessional>('healthcareProfessional', professionalSelection, ids)
}
