export type Result<T> = {
    data: T,
    hasErrors: boolean,
    errors?: Error[]
}

export type Error = {
    field: string,
    errorCode: ErrorCode,
    httpStatus?: number,
    /** How many rows the error is about, such as the upcoming bookings that keep a facility from being archived. */
    count?: number,
}

export enum ErrorCode {
    SERVER_ERROR = 'SERVER_ERROR',
    NOT_FOUND = 'NOT_FOUND',
    REQUIRED = 'REQUIRED',
    MISSING_INPUT = 'MISSING_INPUT',
    NEGATIVE_NUMBER = 'NEGATIVE_NUMBER',
    INVALID_ID = 'INVALID_ID',
    INVALID_LENGTH_TOO_LONG = 'INVALID_LENGTH_NAME_TOO_LONG',
    MAX_LIMIT = 'MAX_LIMIT',
    MIN_LIMIT = 'MIN_LIMIT',
    INVALID_EMAIL = 'INVALID_EMAIL',
    INVALID_PHONE_NUMBER = 'INVALID_PHONE_NUMBER',
    INVALID_WEBSITE = 'INVALID_WEBSITE',
    INVALID_SUBMISSION_APPROVAL = 'INVALID_SUBMISSION_APPROVAL',
    SUBMISSION_ALREADY_APPROVED = 'SUBMISSION_ALREADY_APPROVED',
    CREATEPROFFESIONAL_FACILITYIDS_REQUIRED = 'CREATEPROFFESIONAL_FACILITYIDS_REQUIRED',
    UPDATEPROFFESIONAL_FACILITYIDS_REQUIRED = 'UPDATEPROFFESIONAL_FACILITYIDS_REQUIRED',
    INTERNAL_SERVER_ERROR = 'INTERNAL_SERVER_ERROR',
    CONTAINS_INVALID_CHARACTER = 'CONTAINS_INVALID_CHARACTER',
    CONTAINS_DUPLICATE_LOCAL = 'CONTAINS_DUPLICATE_LOCAL',
    CONTAINS_JAPANESE_CHARACTER = 'CONTAINS_JAPANESE_CHARACTER',
    CONTAINS_LATIN_CHARACTER = 'CONTAINS_LATIN_CHARACTER',
    /** A professional needs a romaji (en_US) name and a Japanese (ja_JP) name. */
    NAME_LOCALE_REQUIRED = 'NAME_LOCALE_REQUIRED',
    /** A professional name is only stored in en_US or ja_JP. */
    NAME_LOCALE_NOT_ALLOWED = 'NAME_LOCALE_NOT_ALLOWED',
    /** Only the romaji name has a middle name. */
    MIDDLE_NAME_NOT_ALLOWED = 'MIDDLE_NAME_NOT_ALLOWED',
    ORDERBY_OPTION_INVALID = 'ORDERBY_OPTION_INVALID',
    ORDERBY_OPTION_NOT_FOUND = 'ORDERBY_OPTION_NOT_FOUND',
    ORDERBY_OPTION_MAX_LIMIT = 'ORDERBY_OPTION_MAX_LIMIT',
    ORDERBY_FIELD_SELECTED_TWICE = 'ORDERBY_FIELD_SELECTED_TWICE',
    INVALID_LANGUAGE_INPUT = 'INVALID_LANGUAGE_INPUT',
    INVALID_INPUT = 'INVALID_INPUT',
    FORBIDDEN = 'FORBIDDEN',
    TOO_MANY_REQUESTS = 'TOO_MANY_REQUESTS',
    OPEN_REQUEST_LIMIT = 'OPEN_REQUEST_LIMIT',
    /** The patient chose SMS at a clinic that does not offer it. */
    SMS_NOT_OFFERED = 'SMS_NOT_OFFERED',
    /** SMS cannot be turned on for a clinic until the API can send it (SMS_ENABLED). */
    SMS_NOT_AVAILABLE = 'SMS_NOT_AVAILABLE',
    /** The patient chose SMS with a phone number that cannot take a text: a landline, or no country code. */
    SMS_PHONE_NOT_MOBILE = 'SMS_PHONE_NOT_MOBILE',
    /** Too many SMS requests: this number's open requests at the clinic, or every clinic's in the last hour or day. */
    SMS_LIMIT_REACHED = 'SMS_LIMIT_REACHED',
    SMS_CODE_REQUIRED = 'SMS_CODE_REQUIRED',
    SMS_CODE_INVALID = 'SMS_CODE_INVALID',
    SMS_CODE_EXPIRED = 'SMS_CODE_EXPIRED',
    SMS_CODE_NOT_SENT = 'SMS_CODE_NOT_SENT',
    /** A facility with an upcoming requested or confirmed appointment is not archived. count says how many. */
    FACILITY_HAS_UPCOMING_BOOKINGS = 'FACILITY_HAS_UPCOMING_BOOKINGS',
    /** A professional with an upcoming requested or confirmed appointment is not deleted. count says how many. */
    PROFESSIONAL_HAS_UPCOMING_BOOKINGS = 'PROFESSIONAL_HAS_UPCOMING_BOOKINGS',
    /** The facility or professional is already archived. Reload to see the reason. */
    ALREADY_ARCHIVED = 'ALREADY_ARCHIVED',
    /** Unarchive was asked for a facility or professional that is not archived. */
    NOT_ARCHIVED = 'NOT_ARCHIVED',
    /** The facility is already hidden. Reload to see the reason. */
    ALREADY_HIDDEN = 'ALREADY_HIDDEN',
    /** Unhide was asked for a facility that is not hidden. */
    NOT_HIDDEN = 'NOT_HIDDEN',
    INTERPRETER_HAS_BOOKINGS = 'INTERPRETER_HAS_BOOKINGS',
    /**
     * A professional needs exactly one primary clinical license among their degrees. Two or more
     * clinical licenses need the moderator to pick one; no clinical license needs one added.
     */
    PRIMARY_LICENSE_REQUIRED = 'PRIMARY_LICENSE_REQUIRED',
    /** A facility that is not online needs a Google place id. */
    PLACE_ID_REQUIRED = 'PLACE_ID_REQUIRED',
    /** A confirmed online facility needs an https website, where the moderator checked it is run from Japan. */
    ONLINE_WEBSITE_REQUIRED = 'ONLINE_WEBSITE_REQUIRED',
    /** A PayPay QR that is not a PNG, JPEG, or WebP up to 1 MB, or not this clinic's upload (online consult v2 §3.3). */
    PAYMENT_QR_INVALID = 'PAYMENT_QR_INVALID',
    /** A correction changed a field without the reason that field belongs to. */
    CORRECTION_FIELD_WITHOUT_REASON = 'CORRECTION_FIELD_WITHOUT_REASON',
    /** A WRONG_CITY correction was approved before a moderator chose the city. */
    CORRECTION_CITY_REQUIRED = 'CORRECTION_CITY_REQUIRED',
    /** The facility exists but is not published, so visitors cannot report on it. */
    FACILITY_NOT_PUBLISHED = 'FACILITY_NOT_PUBLISHED',
    /** The update does not apply to this kind of submission, such as a whole facility on a correction. */
    SUBMISSION_KIND_MISMATCH = 'SUBMISSION_KIND_MISMATCH',
    /** A duplicate report must link to a Find a Doc listing over https. */
    INVALID_LISTING_URL = 'INVALID_LISTING_URL',
    /** Someone else changed the submission status first. Reload and decide again. */
    SUBMISSION_STATUS_CHANGED = 'SUBMISSION_STATUS_CHANGED',
    /** A new doctor submission names no facility: neither a directory facility nor a Maps link. */
    SUBMISSION_FACILITY_REQUIRED = 'SUBMISSION_FACILITY_REQUIRED',
    /** A new doctor submission's Maps link is not an https Google Maps link. */
    SUBMISSION_MAPS_URL_INVALID = 'SUBMISSION_MAPS_URL_INVALID',
    /** An online-only clinic is named by its website alone, never with a directory facility or a Maps link. */
    SUBMISSION_ONLINE_CLINIC_CONFLICT = 'SUBMISSION_ONLINE_CLINIC_CONFLICT',
    /** The listing's professional already exists, so its facility cannot change from the submission. */
    SUBMISSION_FACILITY_LOCKED = 'SUBMISSION_FACILITY_LOCKED',
    /** An opening-hours block has a bad time, closes before it opens, or overlaps another. */
    INVALID_OPENING_HOURS = 'INVALID_OPENING_HOURS',
    /** A facility visitor note needs both English and Japanese, or neither. */
    ADDITIONAL_INFO_BOTH_LANGUAGES = 'ADDITIONAL_INFO_BOTH_LANGUAGES',
    /** A professional gender outside MALE, FEMALE, UNSPECIFIED, and UNKNOWN. */
    INVALID_GENDER = 'INVALID_GENDER',
    /** The export file would pass what one API response can carry. Pick a shorter period or fewer columns. */
    EXPORT_TOO_LARGE = 'EXPORT_TOO_LARGE',
    /** The GraphQL operation asks for too many root fields, aliases, or nesting levels in one request. */
    OPERATION_TOO_LARGE = 'OPERATION_TOO_LARGE',
    /** The facility already has a verified owner, or the user already manages it. */
    LISTING_ALREADY_MANAGED = 'LISTING_ALREADY_MANAGED',
    /** Only a published facility (a city, or a confirmed online clinic, and not archived or hidden) can be claimed. */
    LISTING_NOT_CLAIMABLE = 'LISTING_NOT_CLAIMABLE',
    /** The claim is not a draft, so it can no longer change. */
    LISTING_CLAIM_NOT_DRAFT = 'LISTING_CLAIM_NOT_DRAFT',
    /** The claim still needs the claimant's details, a contact check, or a document. */
    LISTING_CLAIM_INCOMPLETE = 'LISTING_CLAIM_INCOMPLETE',
    /** The claim's status changed since it was read. */
    LISTING_CLAIM_STATUS_CHANGED = 'LISTING_CLAIM_STATUS_CHANGED',
    /** The contact code is wrong. */
    CONTACT_CODE_WRONG = 'CONTACT_CODE_WRONG',
    /** Five wrong codes, or no call yet: a moderator calls again with a new code. */
    CONTACT_CODE_LOCKED = 'CONTACT_CODE_LOCKED',
    /** The uploaded document is missing, too large, or the wrong type. */
    CLAIM_DOCUMENT_INVALID = 'CLAIM_DOCUMENT_INVALID',
    /** A change request is already waiting for a moderator. */
    CHANGE_REQUEST_PENDING = 'CHANGE_REQUEST_PENDING',
    /** The change request asks for nothing. */
    CHANGE_REQUEST_EMPTY = 'CHANGE_REQUEST_EMPTY',
    /** A rejection needs a note the claimant or doctor can read. */
    DECISION_NOTE_REQUIRED = 'DECISION_NOTE_REQUIRED',
    /** The doctor is not linked to this clinic. */
    PROFESSIONAL_NOT_AT_FACILITY = 'PROFESSIONAL_NOT_AT_FACILITY',
    /** Another clinic already invited this doctor, or the doctor's account is claimed. */
    PROFESSIONAL_ALREADY_INVITED = 'PROFESSIONAL_ALREADY_INVITED',
    /** The license was already checked, or is waiting for a check. */
    LICENSE_ALREADY_SUBMITTED = 'LICENSE_ALREADY_SUBMITTED'
}
