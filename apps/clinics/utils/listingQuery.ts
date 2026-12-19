import { gql } from 'graphql-request'
import type {
    Facility,
    HealthcareProfessional,
    ListingChangeRequest,
    ListingClaim,
    ListingClaimDocumentKind,
    ListingClaimDocumentUploadUrl,
    ManagedListing,
    ManagedProfessional,
    MyProfessionalProfile,
    RequestListingChangeInput,
    RequestMyProfileChangeInput,
    SubmitMyLicenseInput,
    UpdateListingClaimInput,
    UpdateManagedListingInput,
    UpdateMyProfessionalProfileInput
} from '@findadoc/graphql'
import type { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'
import { gqlClient, graphQLClientRequestWithRetry, initializeGqlClient } from '@findadoc/web-base/utils/graphql'
import { facilitySelection, professionalSelection } from '@findadoc/web-base/utils/graphqlSelection'

/**
 * Listing claims, managed listings, and doctor profiles (apps/server/docs/listing-claims.md).
 * The API checks every call against the signed-in account: its own claims, the clinics it
 * manages, and its own doctor profile.
 */

/** A call's data, or the first error code the API sent. */
export type ListingResult<T> = { ok: true, data: T } | { ok: false, errorCode: ErrorCode | null }

const CLAIM_FIELDS = `
  id
  facilityId
  facilityNameEn
  facilityNameJa
  facilityPhone
  facilityEmail
  status
  claimantName
  claimantTitle
  attested
  emailDomainMatched
  contactVerified
  contactCodeAttemptsLeft
  contactCodeEmailedAt
  contactCodeEmailsLeft
  documentKind
  hasDocument
  submittedAt
  decidedAt
  decisionNote
  createdDate
`

const CHANGE_FIELDS = `
  id
  facilityId
  professionalId
  changes
  status
  decidedAt
  decisionNote
  createdDate
`

const MANAGED_PROFESSIONAL_FIELDS = `
  professionalId
  names { firstName middleName lastName locale }
  invitedEmail
  claimed
  invitedByAnotherClinic
  licenseStatus
`

const LISTING_FIELDS = `
  facilityId
  nameEn
  nameJa
  role
  hasBookingPlan
  pendingChange { ${CHANGE_FIELDS} }
  professionals { ${MANAGED_PROFESSIONAL_FIELDS} }
`

const PROFILE_FIELDS = `
  professionalId
  licenseStatus
  licenseDecisionNote
  pendingChange { ${CHANGE_FIELDS} }
`

const READ = { retryAmount: 1, abortAfterMs: 10000 }
const WRITE = { retryAmount: 0, abortAfterMs: 8000 }

async function call<T>(
    document: string,
    variables: Record<string, unknown>,
    options: { retryAmount: number, abortAfterMs: number }
): Promise<ListingResult<T>> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<T>(gqlClient.request.bind(gqlClient), document, variables, options)
    return response.hasErrors
        ? { ok: false, errorCode: response.errors?.[0]?.code ?? null }
        : { ok: true, data: response.data }
}

async function read<T>(document: string, variables: Record<string, unknown>): Promise<T | null> {
    const result = await call<T>(document, variables, READ)
    return result.ok ? result.data : null
}

/** The home page: claims, listings, and the doctor profile in one request. */
export type ListingHome = {
    myListingClaims: ListingClaim[]
    myListings: ManagedListing[]
    myProfessionalProfile: MyProfessionalProfile | null
}

export function fetchListingHome(): Promise<ListingHome | null> {
    return read<ListingHome>(gql`
      query ListingHome {
        myListingClaims { ${CLAIM_FIELDS} }
        myListings { ${LISTING_FIELDS} }
        myProfessionalProfile { ${PROFILE_FIELDS} }
      }
    `, {})
}

/** One of the user's own claims, or null when it is not theirs or the call failed. */
export async function fetchMyClaim(claimId: string): Promise<ListingClaim | null> {
    const data = await read<{ myListingClaims: ListingClaim[] }>(gql`
      query MyListingClaims { myListingClaims { ${CLAIM_FIELDS} } }
    `, {})
    return data?.myListingClaims.find(claim => claim.id === claimId) ?? null
}

/** Published clinics whose English or Japanese name matches, for the claim search. */
export async function searchClaimableClinics(query: string): Promise<Facility[] | null> {
    const data = await read<{ facilities: Facility[] }>(gql`
      query ClaimSearch($filters: FacilitySearchFilters!) {
        facilities(filters: $filters) { id nameEn nameJa contact { phone address { cityEn cityJa prefectureEn prefectureJa } } }
      }
    `, { filters: { query: query.trim(), limit: 10 } })
    return data?.facilities ?? null
}

export async function fetchFacility(id: string): Promise<Facility | null> {
    const data = await read<{ facility: Facility | null }>(gql`
      query ListingFacility($id: ID!) { facility(id: $id) { ${facilitySelection} } }
    `, { id })
    return data?.facility ?? null
}

export async function fetchProfessional(id: string): Promise<HealthcareProfessional | null> {
    const data = await read<{ healthcareProfessional: HealthcareProfessional | null }>(gql`
      query ListingProfessional($id: ID!) { healthcareProfessional(id: $id) { ${professionalSelection} } }
    `, { id })
    return data?.healthcareProfessional ?? null
}

export async function fetchManagedListing(facilityId: string): Promise<ManagedListing | null> {
    const data = await read<{ managedListing: ManagedListing | null }>(gql`
      query ManagedListing($facilityId: ID!) { managedListing(facilityId: $facilityId) { ${LISTING_FIELDS} } }
    `, { facilityId })
    return data?.managedListing ?? null
}

// Claims

export async function startListingClaim(facilityId: string): Promise<ListingResult<ListingClaim>> {
    const result = await call<{ startListingClaim: ListingClaim }>(gql`
      mutation StartListingClaim($facilityId: ID!) { startListingClaim(facilityId: $facilityId) { ${CLAIM_FIELDS} } }
    `, { facilityId }, WRITE)
    return result.ok ? { ok: true, data: result.data.startListingClaim } : result
}

export async function updateListingClaim(input: UpdateListingClaimInput): Promise<ListingResult<ListingClaim>> {
    const result = await call<{ updateListingClaim: ListingClaim }>(gql`
      mutation UpdateListingClaim($input: UpdateListingClaimInput!) { updateListingClaim(input: $input) { ${CLAIM_FIELDS} } }
    `, { input }, WRITE)
    return result.ok ? { ok: true, data: result.data.updateListingClaim } : result
}

export async function confirmContactCode(claimId: string, code: string): Promise<ListingResult<ListingClaim>> {
    const result = await call<{ confirmListingClaimContactCode: ListingClaim }>(gql`
      mutation ConfirmContactCode($claimId: ID!, $code: String!) {
        confirmListingClaimContactCode(claimId: $claimId, code: $code) { ${CLAIM_FIELDS} }
      }
    `, { claimId, code }, WRITE)
    return result.ok ? { ok: true, data: result.data.confirmListingClaimContactCode } : result
}

/** Emails a new contact code to the email on the listing. */
export async function emailContactCode(claimId: string): Promise<ListingResult<ListingClaim>> {
    const result = await call<{ emailListingClaimContactCode: ListingClaim }>(gql`
      mutation EmailContactCode($claimId: ID!) {
        emailListingClaimContactCode(claimId: $claimId) { ${CLAIM_FIELDS} }
      }
    `, { claimId }, WRITE)
    return result.ok ? { ok: true, data: result.data.emailListingClaimContactCode } : result
}

/** Asks for an upload URL, PUTs the file, and attaches it to the claim. */
export async function uploadClaimDocument(
    claimId: string,
    kind: ListingClaimDocumentKind,
    file: File
): Promise<ListingResult<ListingClaim>> {
    const target = await call<{ createListingClaimDocumentUploadUrl: ListingClaimDocumentUploadUrl }>(gql`
      mutation ClaimDocumentUploadUrl($input: CreateListingClaimDocumentUploadUrlInput!) {
        createListingClaimDocumentUploadUrl(input: $input) { objectKey uploadUrl headers { name value } expiresAt }
      }
    `, { input: { claimId, contentType: file.type, byteSize: file.size } }, WRITE)
    if (!target.ok) {
        return target
    }
    const signed = target.data.createListingClaimDocumentUploadUrl
    const headers = new Headers(signed.headers.map(header => [header.name, header.value]))
    const uploaded = await fetch(signed.uploadUrl, { method: 'PUT', headers, body: file }).then(
        response => response.ok,
        () => false
    )
    if (!uploaded) {
        return { ok: false, errorCode: null }
    }
    const result = await call<{ setListingClaimDocument: ListingClaim }>(gql`
      mutation SetClaimDocument($input: SetListingClaimDocumentInput!) {
        setListingClaimDocument(input: $input) { ${CLAIM_FIELDS} }
      }
    `, { input: { claimId, kind, objectKey: signed.objectKey } }, WRITE)
    return result.ok ? { ok: true, data: result.data.setListingClaimDocument } : result
}

export async function submitListingClaim(claimId: string): Promise<ListingResult<ListingClaim>> {
    const result = await call<{ submitListingClaim: ListingClaim }>(gql`
      mutation SubmitListingClaim($claimId: ID!) { submitListingClaim(claimId: $claimId) { ${CLAIM_FIELDS} } }
    `, { claimId }, WRITE)
    return result.ok ? { ok: true, data: result.data.submitListingClaim } : result
}

export async function withdrawListingClaim(claimId: string): Promise<ListingResult<ListingClaim>> {
    const result = await call<{ withdrawListingClaim: ListingClaim }>(gql`
      mutation WithdrawListingClaim($claimId: ID!) { withdrawListingClaim(claimId: $claimId) { ${CLAIM_FIELDS} } }
    `, { claimId }, WRITE)
    return result.ok ? { ok: true, data: result.data.withdrawListingClaim } : result
}

// The managed listing

export async function updateManagedListing(input: UpdateManagedListingInput): Promise<ListingResult<ManagedListing>> {
    const result = await call<{ updateManagedListing: ManagedListing }>(gql`
      mutation UpdateManagedListing($input: UpdateManagedListingInput!) {
        updateManagedListing(input: $input) { ${LISTING_FIELDS} }
      }
    `, { input }, WRITE)
    return result.ok ? { ok: true, data: result.data.updateManagedListing } : result
}

export async function requestListingChange(input: RequestListingChangeInput): Promise<ListingResult<ListingChangeRequest>> {
    const result = await call<{ requestListingChange: ListingChangeRequest }>(gql`
      mutation RequestListingChange($input: RequestListingChangeInput!) {
        requestListingChange(input: $input) { ${CHANGE_FIELDS} }
      }
    `, { input }, WRITE)
    return result.ok ? { ok: true, data: result.data.requestListingChange } : result
}

export async function withdrawChangeRequest(requestId: string): Promise<ListingResult<ListingChangeRequest>> {
    const result = await call<{ withdrawListingChangeRequest: ListingChangeRequest }>(gql`
      mutation WithdrawListingChange($requestId: ID!) {
        withdrawListingChangeRequest(requestId: $requestId) { ${CHANGE_FIELDS} }
      }
    `, { requestId }, WRITE)
    return result.ok ? { ok: true, data: result.data.withdrawListingChangeRequest } : result
}

export async function inviteProfessional(
    facilityId: string,
    professionalId: string,
    email: string
): Promise<ListingResult<ManagedProfessional>> {
    const result = await call<{ inviteProfessional: ManagedProfessional }>(gql`
      mutation InviteProfessional($input: InviteProfessionalInput!) {
        inviteProfessional(input: $input) { ${MANAGED_PROFESSIONAL_FIELDS} }
      }
    `, { input: { facilityId, professionalId, email: email.trim() } }, WRITE)
    return result.ok ? { ok: true, data: result.data.inviteProfessional } : result
}

// The doctor's own profile

export async function updateMyProfessionalProfile(
    input: UpdateMyProfessionalProfileInput
): Promise<ListingResult<MyProfessionalProfile>> {
    const result = await call<{ updateMyProfessionalProfile: MyProfessionalProfile }>(gql`
      mutation UpdateMyProfile($input: UpdateMyProfessionalProfileInput!) {
        updateMyProfessionalProfile(input: $input) { ${PROFILE_FIELDS} }
      }
    `, { input }, WRITE)
    return result.ok ? { ok: true, data: result.data.updateMyProfessionalProfile } : result
}

export async function submitMyLicense(input: SubmitMyLicenseInput): Promise<ListingResult<MyProfessionalProfile>> {
    const result = await call<{ submitMyLicense: MyProfessionalProfile }>(gql`
      mutation SubmitMyLicense($input: SubmitMyLicenseInput!) { submitMyLicense(input: $input) { ${PROFILE_FIELDS} } }
    `, { input }, WRITE)
    return result.ok ? { ok: true, data: result.data.submitMyLicense } : result
}

export async function requestMyProfileChange(
    input: RequestMyProfileChangeInput
): Promise<ListingResult<ListingChangeRequest>> {
    const result = await call<{ requestMyProfileChange: ListingChangeRequest }>(gql`
      mutation RequestMyProfileChange($input: RequestMyProfileChangeInput!) {
        requestMyProfileChange(input: $input) { ${CHANGE_FIELDS} }
      }
    `, { input }, WRITE)
    return result.ok ? { ok: true, data: result.data.requestMyProfileChange } : result
}
