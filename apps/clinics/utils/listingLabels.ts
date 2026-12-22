import { ListingClaimDocumentKind, ListingClaimStatus, ProfessionalLicenseStatus } from '@findadoc/graphql'

/** Message keys for the listing enums, so every page names a status the same way. */
const CLAIM_STATUS_KEYS: Readonly<Record<ListingClaimStatus, string>> = {
    [ListingClaimStatus.Draft]: 'listing.claimStatus.draft',
    [ListingClaimStatus.Pending]: 'listing.claimStatus.pending',
    [ListingClaimStatus.Approved]: 'listing.claimStatus.approved',
    [ListingClaimStatus.Rejected]: 'listing.claimStatus.rejected',
    [ListingClaimStatus.Withdrawn]: 'listing.claimStatus.withdrawn'
}

const LICENSE_STATUS_KEYS: Readonly<Record<ProfessionalLicenseStatus, string>> = {
    [ProfessionalLicenseStatus.Unsubmitted]: 'listing.license.unsubmitted',
    [ProfessionalLicenseStatus.Pending]: 'listing.license.pending',
    [ProfessionalLicenseStatus.Verified]: 'listing.license.verified',
    [ProfessionalLicenseStatus.Rejected]: 'listing.license.rejected'
}

export const CLAIM_DOCUMENT_KINDS: readonly ListingClaimDocumentKind[] = [
    ListingClaimDocumentKind.InsuranceDesignation,
    ListingClaimDocumentKind.OpeningNotice,
    ListingClaimDocumentKind.RegistryCertificate
]

const DOCUMENT_KIND_KEYS: Readonly<Record<ListingClaimDocumentKind, string>> = {
    [ListingClaimDocumentKind.InsuranceDesignation]: 'listing.claim.documentKinds.insuranceDesignation',
    [ListingClaimDocumentKind.OpeningNotice]: 'listing.claim.documentKinds.openingNotice',
    [ListingClaimDocumentKind.RegistryCertificate]: 'listing.claim.documentKinds.registryCertificate'
}

export function claimStatusKey(status: ListingClaimStatus): string {
    return CLAIM_STATUS_KEYS[status]
}

export function licenseStatusKey(status: ProfessionalLicenseStatus): string {
    return LICENSE_STATUS_KEYS[status]
}

export function documentKindKey(kind: ListingClaimDocumentKind): string {
    return DOCUMENT_KIND_KEYS[kind]
}
