import { ListingClaimStatus, type ListingClaim } from '@findadoc/graphql'

/**
 * The claimant's steps before sending, in order (apps/server/docs/listing-claims.md). The phone
 * check comes after: a moderator calls the listed number once the claim is in the queue.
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

/** True while a sent claim waits for the moderator's call and the claimant's code. */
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
