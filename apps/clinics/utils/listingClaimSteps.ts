import { ListingClaimStatus, type ListingClaim } from '@findadoc/graphql'

/**
 * The claimant's steps before sending, in order (apps/server/docs/listing-claims.md). The contact
 * check comes after: a code emailed to the listing's email, or a moderator's call to its phone.
 */
export const CLAIM_STEPS = ['details', 'document', 'review'] as const

export type ClaimStep = typeof CLAIM_STEPS[number]

type ClaimProgress = Pick<ListingClaim, 'attested' | 'claimantName' | 'hasDocument' | 'documentKind'>

/** Which steps are done. Review is done only once the claim is sent. */
export function completedClaimSteps(claim: ClaimProgress): Set<ClaimStep> {
    const done = new Set<ClaimStep>()
    if (claim.attested && typeof claim.claimantName === 'string' && claim.claimantName !== '') {
        done.add('details')
    }
    if (claim.hasDocument && claim.documentKind !== null && claim.documentKind !== undefined) {
        done.add('document')
    }
    return done
}

/** True when the claim can be sent: who they are and one document. */
export function canSubmitClaim(claim: ClaimProgress): boolean {
    const done = completedClaimSteps(claim)
    return done.has('details') && done.has('document')
}

/** The first step still to do, or review once the others are done. */
export function nextClaimStep(claim: ClaimProgress): ClaimStep {
    const done = completedClaimSteps(claim)
    return CLAIM_STEPS.find(step => step !== 'review' && !done.has(step)) ?? 'review'
}

/** The step a draft shows: the one asked for when it is reachable, else the next one to do. */
export function visibleClaimStep(claim: ClaimProgress, requested: unknown): ClaimStep {
    const next = nextClaimStep(claim)
    const asked = CLAIM_STEPS.find(step => step === requested)
    if (asked === undefined) {
        return next
    }
    return CLAIM_STEPS.indexOf(asked) <= CLAIM_STEPS.indexOf(next) ? asked : next
}

/** True while a sent claim waits for the claimant's contact code. */
export function awaitsContactCode(claim: Pick<ListingClaim, 'status' | 'contactVerified'>): boolean {
    return claim.status === ListingClaimStatus.Pending && !claim.contactVerified
}

/** Only PDF, JPEG, or PNG up to 8 MB, as the API takes. */
export const CLAIM_DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const
export const CLAIM_DOCUMENT_MAX_BYTES = 8 * 1024 * 1024

export function claimDocumentProblem(file: Pick<File, 'type' | 'size'>): 'type' | 'size' | null {
    if (!(CLAIM_DOCUMENT_TYPES as readonly string[]).includes(file.type)) {
        return 'type'
    }
    if (file.size < 1 || file.size > CLAIM_DOCUMENT_MAX_BYTES) {
        return 'size'
    }
    return null
}

type ContactClaim = Pick<
    ListingClaim,
    | 'status'
    | 'contactVerified'
    | 'emailDomainMatched'
    | 'facilityEmail'
    | 'facilityPhone'
    | 'contactCodeEmailedAt'
    | 'contactCodeEmailsLeft'
>

/** Where the contact check stands, as the claim page says it. */
export type ContactCheckState = 'emailMatched' | 'verified' | 'emailed' | 'canEmail' | 'willCall' | 'willContact'

export function contactCheckState(claim: ContactClaim): ContactCheckState {
    if (claim.emailDomainMatched) {
        return 'emailMatched'
    }
    if (claim.contactVerified) {
        return 'verified'
    }
    if (hasListingEmail(claim) && claim.contactCodeEmailsLeft > 0) {
        return isPresent(claim.contactCodeEmailedAt) ? 'emailed' : 'canEmail'
    }
    return isPresent(claim.facilityPhone) ? 'willCall' : 'willContact'
}

/** True when the claimant can have a code emailed now: a sent claim, an email on the listing, sends left. */
export function canEmailContactCode(claim: ContactClaim): boolean {
    return awaitsContactCode(claim) && hasListingEmail(claim) && claim.contactCodeEmailsLeft > 0
}

function hasListingEmail(claim: Pick<ListingClaim, 'facilityEmail'>): boolean {
    return isPresent(claim.facilityEmail)
}

function isPresent(value: string | null | undefined): value is string {
    return typeof value === 'string' && value !== ''
}
