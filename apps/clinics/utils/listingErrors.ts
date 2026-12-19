import { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'

type Translate = (key: string) => string

/** The listing error codes with their own message. Any other code gets the general one. */
const LISTING_ERROR_KEYS: Partial<Record<ErrorCode, string>> = {
    [ErrorCode.LISTING_ALREADY_MANAGED]: 'listing.errors.alreadyManaged',
    [ErrorCode.LISTING_NOT_CLAIMABLE]: 'listing.errors.notClaimable',
    [ErrorCode.LISTING_CLAIM_NOT_DRAFT]: 'listing.errors.claimNotDraft',
    [ErrorCode.LISTING_CLAIM_INCOMPLETE]: 'listing.errors.claimIncomplete',
    [ErrorCode.LISTING_CLAIM_STATUS_CHANGED]: 'listing.errors.statusChanged',
    [ErrorCode.CONTACT_CODE_WRONG]: 'listing.errors.codeWrong',
    [ErrorCode.CONTACT_CODE_LOCKED]: 'listing.errors.codeLocked',
    [ErrorCode.CONTACT_EMAIL_UNAVAILABLE]: 'listing.errors.emailUnavailable',
    [ErrorCode.CONTACT_EMAIL_TOO_SOON]: 'listing.errors.emailTooSoon',
    [ErrorCode.CONTACT_EMAIL_LIMIT]: 'listing.errors.emailLimit',
    [ErrorCode.CLAIM_DOCUMENT_INVALID]: 'listing.errors.documentInvalid',
    [ErrorCode.CHANGE_REQUEST_PENDING]: 'listing.errors.changePending',
    [ErrorCode.CHANGE_REQUEST_EMPTY]: 'listing.errors.changeEmpty',
    [ErrorCode.PROFESSIONAL_NOT_AT_FACILITY]: 'listing.errors.notAtFacility',
    [ErrorCode.PROFESSIONAL_ALREADY_INVITED]: 'listing.errors.alreadyInvited',
    [ErrorCode.LICENSE_ALREADY_SUBMITTED]: 'listing.errors.licenseSubmitted',
    [ErrorCode.UNAUTHORIZED]: 'listing.errors.notAllowed'
}

/** A message for a failed listing call: its own when the code has one, else "could not save". */
export function listingErrorMessage(code: ErrorCode | null, t: Translate): string {
    const key = code === null ? undefined : LISTING_ERROR_KEYS[code]
    return t(key ?? 'clinicDashboard.saveFailed')
}
