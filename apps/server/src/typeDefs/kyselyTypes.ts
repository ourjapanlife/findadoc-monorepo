import type { ColumnType, Generated } from 'kysely'
import * as gqlTypes from '@findadoc/graphql'

/**
 * Kysely Database types with proper JSONB typing
 * 
 * We override the auto-generated types to use our GraphQL types
 * for JSONB columns instead of generic 'Json' or 'unknown'.
 * 
 * This gives us:
 * - Full type safety (no 'as any' needed)
 * - Autocomplete in IDE
 * - Compile-time checks
 */

/**
 * Facilities Table
 * 
 * ColumnType<SelectType, InsertType, UpdateType>:
 * - SelectType: Type when reading from DB (SELECT)
 * - InsertType: Type when inserting (INSERT)
 * - UpdateType: Type when updating (UPDATE)
 */
export interface FacilitiesTable {
    id: Generated<string>
    code: string | null
    name_en: string
    name_ja: string
    contact: ColumnType<gqlTypes.Contact, gqlTypes.ContactInput, gqlTypes.ContactInput>
    map_latitude: number | null
    map_longitude: number | null
    created_date: string
    updated_date: string
    firestore_id: string | null
    payment_options: ColumnType<
        gqlTypes.PaymentOption[] | null,
        string,
        string
    >
    city_id: string | null
    google_place_id: string | null
    source: string | null
    verification_status: string
    supported_languages: ColumnType<gqlTypes.Locale[], string, string>
    /** Care services. Defaults to [] (unknown). May come back as a JSON string. */
    care_services: ColumnType<gqlTypes.CareService[] | string, string | undefined, string>
    japanese_insurance: ColumnType<
        gqlTypes.JapaneseInsurance | null,
        gqlTypes.JapaneseInsurance | null | undefined,
        gqlTypes.JapaneseInsurance | null
    >
    japanese_insurance_source: ColumnType<string | null, string | null | undefined, string | null>
    /** Opening-hours blocks. Defaults to [] (unknown). May come back as a JSON string. */
    opening_hours: ColumnType<gqlTypes.OpeningHours[] | string, string | undefined, string>
    additional_info_en: ColumnType<string | null, string | null | undefined, string | null>
    additional_info_ja: ColumnType<string | null, string | null | undefined, string | null>
    online: Generated<boolean>
    search_text: Generated<string>
    /** When a moderator archived the row. Null is active; archived rows stay out of public reads. */
    archived_at: ColumnType<string | null, string | null | undefined, string | null>
    /** Why it was archived. Set exactly when archived_at is set (CHECK *_archive_reason). */
    archived_reason: ColumnType<string | null, string | null | undefined, string | null>
    /** Auth0 sub of the moderator who archived it, like audit_logs.updated_by. */
    archived_by: ColumnType<string | null, string | null | undefined, string | null>
    /** When a moderator hid the row. Null is listed; hidden rows stay out of public directory reads. */
    hidden_at: ColumnType<string | null, string | null | undefined, string | null>
    /** Why it was hidden. Set exactly when hidden_at is set (CHECK facilities_hidden_reason). */
    hidden_reason: ColumnType<string | null, string | null | undefined, string | null>
    /** Auth0 sub of the moderator who hid it, like audit_logs.updated_by. */
    hidden_by: ColumnType<string | null, string | null | undefined, string | null>
    /** A test clinic from the create-test-clinic script. Always hidden; claimable and readable by id. */
    is_test: Generated<boolean>
}

export interface PrefecturesTable {
    id: Generated<string>
    name_en: string
    name_ja: string
    slug: string
}

export interface CitiesTable {
    id: Generated<string>
    prefecture_id: string
    slug: string
    name_en: string
    name_ja: string
    lg_code: string
    google_place_id: string | null
    google_place_id_checked_at: string | null
}

/**
 * Named society or collaboration. A new affiliation is a row, not an enum value.
 */
export interface AffiliationsTable {
    id: Generated<string>
    name_en: string
    name_ja: string | null
    website: string | null
    logo_url: string | null
}

/**
 * One membership attaches an affiliation to exactly one facility or one healthcare professional.
 */
export interface AffiliationMembershipsTable {
    id: Generated<string>
    affiliation_id: string
    facilities_id: string | null
    hps_id: string | null
}

/**
 * HPs (Healthcare Professionals) Table
 */
export interface HpsTable {
    id: Generated<string>
    names: ColumnType<gqlTypes.LocalizedName[], gqlTypes.LocalizedName[], gqlTypes.LocalizedName[]>
    additional_info_for_patients: string | null
    degrees: ColumnType<gqlTypes.Degree[], gqlTypes.Degree[], gqlTypes.Degree[]>
    primary_license: string | null
    additional_credentials: ColumnType<gqlTypes.Degree[], gqlTypes.Degree[], gqlTypes.Degree[]>
    license_review: string | null
    license_recommendation: string | null
    /** NEEDS_REVIEW or CONFIRMED, null when nothing needs checking. */
    name_review: string | null
    /** MALE, FEMALE, UNSPECIFIED, or UNKNOWN. The database default is UNKNOWN. */
    gender: ColumnType<gqlTypes.Gender, gqlTypes.Gender | undefined, gqlTypes.Gender>
    specialties: ColumnType<gqlTypes.Specialty[], gqlTypes.Specialty[], gqlTypes.Specialty[]>
    spoken_languages: ColumnType<gqlTypes.Locale[], gqlTypes.Locale[], gqlTypes.Locale[]>
    email: string | null
    created_date: string
    updated_date: string
    firestore_id: string | null
    search_text: Generated<string>
    /** When a moderator archived the row. Null is active; archived rows stay out of public reads. */
    archived_at: ColumnType<string | null, string | null | undefined, string | null>
    /** Why it was archived. Set exactly when archived_at is set (CHECK *_archive_reason). */
    archived_reason: ColumnType<string | null, string | null | undefined, string | null>
    /** Auth0 sub of the moderator who archived it, like audit_logs.updated_by. */
    archived_by: ColumnType<string | null, string | null | undefined, string | null>
    /** A test doctor from the create-test-clinic script. Left out of public lists; readable by id. */
    is_test: Generated<boolean>
}

/**
 * HPs-Facilities Junction Table (many-to-many)
 */
export interface HpsFacilitiesTable {
    hps_id: string
    facilities_id: string
}

/**
 * Submissions Table
 */
export interface SubmissionsTable {
    id: Generated<string>
    status: SubmissionStatusEnum
    created_date: string
    updated_date: string
    hps_id: string | null
    facilities_id: string | null
    google_maps_url: string | null
    healthcare_professional_name: string | null
    spoken_languages: ColumnType<gqlTypes.Locale[] | null, gqlTypes.Locale[] | null, gqlTypes.Locale[] | null>
    notes: string | null
    /** The moderator's input shapes. The mapper turns them into the submission shapes on read. */
    facility_partial: ColumnType<
        gqlTypes.CreateFacilityInput | null,
        gqlTypes.CreateFacilityInput | null,
        gqlTypes.CreateFacilityInput | null
    >
    healthcare_professionals_partial: ColumnType<
        gqlTypes.CreateHealthcareProfessionalInput[] | null,
        gqlTypes.CreateHealthcareProfessionalInput[] | null,
        gqlTypes.CreateHealthcareProfessionalInput[] | null
    >
    firestore_id: string | null
    /** When the daily purge clears notes: 365 days after submit, 180 after a decision. */
    retain_until: ColumnType<string | null, string | null | undefined, string | null>
    /** 'listing' or 'correction'. The database default is 'listing'. */
    kind: ColumnType<SubmissionKindEnum, SubmissionKindEnum | undefined, SubmissionKindEnum>
    /** Reason codes a visitor picked. Null on a listing. */
    correction_reasons: ColumnType<gqlTypes.FacilityCorrectionReason[] | null,
        gqlTypes.FacilityCorrectionReason[] | null | undefined, gqlTypes.FacilityCorrectionReason[] | null>
    /** Only the fields a visitor changed. Null on a listing. */
    correction_changes: ColumnType<CorrectionChanges | null, CorrectionChanges | null | undefined,
        CorrectionChanges | null>
    reporter_relation: ColumnType<gqlTypes.CorrectionReporterRelation | null,
        gqlTypes.CorrectionReporterRelation | null | undefined, gqlTypes.CorrectionReporterRelation | null>
    duplicate_listing_url: ColumnType<string | null, string | null | undefined, string | null>
}

/**
 * The fields a visitor changed in a correction, as stored in submissions.correction_changes.
 * A key is present only when the visitor changed that field. cityId is set by a moderator.
 */
export type CorrectionChanges = {
    address?: gqlTypes.PhysicalAddressInput
    phone?: string
    website?: string
    supportedLanguages?: gqlTypes.Locale[]
    paymentOptions?: gqlTypes.PaymentOptionsInput[]
    cityId?: string
}

/**
 * Audit Logs Table
 */
export interface AuditLogsTable {
    id: Generated<string>
    action_type: ActionTypeEnum
    object_type: ObjectTypeEnum
    schema_version: SchemaVersionEnum
    new_value: string | null
    old_value: string | null
    updated_by: string
    updated_date: Generated<string>
}

/** A login account. */
export interface UserTable {
    id: Generated<string>
    display_name: string | null
    profile_pic_url: string | null
    created_date: Generated<string>
    updated_date: string | null
}

/**
 * A clinic-owned page. id is what an account and a future CRM attach to.
 * facility_id is the directory listing for this page.
 */
export interface ClinicSitesTable {
    id: Generated<string>
    facility_id: string | null
    slug: string
    status: string
    share_image_path: string
    hero_path: string
    theme: ColumnType<Record<string, unknown>, string, string>
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** An account on a hosted clinic. owner manages it. staff is the future CRM seat. */
/** Booking account link. Invited by email; the first matching verified sign-in claims auth0_sub. */
export interface ClinicMembershipsTable {
    id: Generated<string>
    clinic_site_id: string | null
    facility_id: string | null
    user_id: string | null
    invited_email: string | null
    auth0_sub: string | null
    invited_by: string | null
    claimed_at: string | null
    role: string
    created_date: Generated<string>
}

export interface ClinicSiteLanguagesTable {
    clinic_site_id: string
    sort_order: number
    code: string
    native_name: string
    bcp47: string
}

/** A doctor on the hosted page. hp_id is the directory professional once one exists. */
export interface ClinicSiteDoctorsTable {
    id: Generated<string>
    clinic_site_id: string
    sort_order: number
    name_ja: string
    name_en: string
    image_path: string
    object_position: string
    hp_id: string | null
}

export interface ClinicSiteLocalesTable {
    clinic_site_id: string
    locale: string
    name: string
    description: string
    document: ColumnType<Record<string, unknown>, string, string>
}

/** Clinic-chosen booking config. The intake form is Find a Doc owned. */
export interface BookingSettingsTable {
    facility_id: string
    clinic_site_id: string | null
    /** Intake forms the clinic offers. The first is the default. */
    form_definition_ids: string[]
    allowed_durations: number[]
    /** The offered length the Book page preselects. Null means 30 when offered, else the shortest. */
    default_duration: number | null
    created_date: Generated<string>
    updated_date: Generated<string>
}

/**
 * How a clinic takes the initial fee (online consult v2 §3.3). One row per facility.
 * Clinic data, not patient data: the patient purge does not touch it.
 */
export interface BookingPaymentSettingsTable {
    facility_id: string
    /** fixed_link: card_url goes in the email. sent_by_staff: staff email a link by hand. */
    card_mode: Generated<'fixed_link' | 'sent_by_staff'>
    /** https only. Required when card_mode is fixed_link. */
    card_url: string | null
    bank_name: string | null
    bank_branch: string | null
    /** ordinary (普通) or checking (当座). */
    bank_account_type: 'ordinary' | 'checking' | null
    /** 1 to 8 digits. */
    bank_account_number: string | null
    bank_account_holder: string | null
    /** uploads/clinic/{facility_id}/paypay/{uuid}.{ext}. PNG, JPEG, or WebP up to 1 MB. */
    paypay_qr_object_key: string | null
    /** Whole yen, 0 or more. Null leaves the fee out of the email. */
    fee_jpy: number | null
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** A facility that may use interpreters. source is who turned it on. docs/booking-interpretation.md */
export interface BookingInterpretationTable {
    facility_id: string
    source: 'pilot' | 'admin'
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** A facility whose patients may ask for SMS as well as email. source is who turned it on. */
export interface BookingSmsTable {
    facility_id: string
    source: 'pilot' | 'admin'
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** One-time codes that confirm a patient's SMS number. Purged a day after they are made. */
export interface BookingSmsVerificationsTable {
    id: Generated<string>
    facility_id: string
    /** E.164. */
    phone: string
    /** sha256 of the row id and the code. */
    code_hash: string
    attempts: Generated<number>
    expires_at: string
    used_at: string | null
    created_date: Generated<string>
}

/** A patient notice not sent yet (booking/patientNotices.ts). Deleted once sent, or after three days. */
export interface BookingPatientNoticesTable {
    id: Generated<string>
    booking_submission_id: string
    /** The appointment status the notice reports, and when the appointment took it. */
    appointment_status: string
    /** Sent only while the appointment's status_changed_at is still this. */
    appointment_changed_at: string | null
    channel: 'email' | 'sms'
    /** The email address, or the E.164 number for a text. */
    destination: string
    /** The rendered email ({ subject, textBody, htmlBody }) or text ({ body }). */
    message: unknown
    attempts: Generated<number>
    next_attempt_at: Generated<string>
    created_date: Generated<string>
}

/** An interpreter, team, or service at a clinic. Null languages: every clinic language. Null capacity: no limit. */
export interface ClinicInterpretersTable {
    id: Generated<string>
    facility_id: string
    /** Staff-facing only. */
    label: string
    languages: string[] | null
    capacity: number | null
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** When an interpreter works, in JST. No rows: whenever the clinic is open. */
export interface ClinicInterpreterHoursTable {
    id: Generated<string>
    interpreter_id: string
    weekday: number
    start_minute: number
    end_minute: number
    created_date: Generated<string>
}

/** Patient booking intake. answers is the scalar map; files are booking_uploads rows. */
export interface BookingSubmissionsTable {
    id: Generated<string>
    facility_id: string | null
    clinic_site_id: string | null
    practitioner_id: string | null
    service_key: string | null
    /** Languages the patient asked for. */
    spoken_languages: ColumnType<string[], string[] | undefined, string[]>
    form_definition_id: string
    form_version: number
    locale: string
    answers: ColumnType<Record<string, string>, Record<string, string>, Record<string, string>>
    status: string
    notify_email_sent_at: string | null
    /** The patient asked for SMS as well as email. Then the answers may have no email. */
    sms_opt_in: ColumnType<boolean, boolean | undefined, boolean>
    /** When the request used a code for its SMS number. Status texts need it. */
    sms_verified_at: ColumnType<string | null, string | null | undefined, string | null>
    cancel_token_hash: string | null
    /** When the patient ticked the health-data consent box. Null on requests sent before it existed. */
    health_data_consented_at: string | null
    /** Consent wording version the server stamped (docs/consent-text/). Null before spec §6. */
    consent_text_version: string | null
    /** When answers was emptied under the retention rule. Null while the answers are kept. */
    answers_purged_at: ColumnType<string | null, string | null | undefined, string | null>
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** One uploaded file for a booking field. object_key is under uploads/booking/. */
export interface BookingUploadsTable {
    id: Generated<string>
    facility_id: string | null
    clinic_site_id: string | null
    booking_submission_id: string | null
    field_id: string
    object_key: string
    content_type: string
    file_name: string
    byte_size: number | null
    sensitivity: string
    retain_until: string | null
    purged_at: string | null
    created_date: Generated<string>
}

/** Staff-painted availability. 30-minute aligned. */
export interface ClinicAvailabilityWindowsTable {
    id: Generated<string>
    facility_id: string | null
    clinic_site_id: string | null
    /** Null is the clinic's own schedule. */
    practitioner_id: string | null
    starts_at: string
    ends_at: string
    created_by: string | null
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** Usual opening hours in Japan time. weekday is ISO (1 Monday, 7 Sunday); minutes after midnight JST. */
export interface ClinicWeeklyHoursTable {
    id: Generated<string>
    facility_id: string
    /** Null is the clinic's own schedule. */
    practitioner_id: string | null
    weekday: number
    start_minute: number
    end_minute: number
    /** weekly, interval, or monthly_nth. */
    recurrence: Generated<string>
    /** interval only: 2 to 12. */
    interval_weeks: number | null
    /** interval only: the first JST day, 'YYYY-MM-DD', on weekday. */
    anchor_date: string | null
    /** monthly_nth only: 1 to 4, or -1 for the last. */
    week_of_month: number | null
    /** First JST day the block applies, inclusive. */
    starts_on: string | null
    /** Last JST day the block applies, inclusive. */
    ends_on: string | null
    created_by: string | null
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** A dated range with no open time: a holiday, a day off, or one closed weekly block. */
export interface ClinicAvailabilityClosuresTable {
    id: Generated<string>
    facility_id: string
    /** Null closes the whole clinic, every doctor included. */
    practitioner_id: string | null
    starts_at: string
    ends_at: string
    reason: string | null
    created_by: string | null
    created_date: Generated<string>
}

/** Patient appointment inside availability. 15-minute start alignment. Requested and confirmed rows hold time. */
export interface BookingAppointmentsTable {
    id: Generated<string>
    facility_id: string | null
    clinic_site_id: string | null
    booking_submission_id: string | null
    /** The schedule this visit holds time on. Null is clinic time. */
    practitioner_id: string | null
    /** The interpreter this visit holds. Null is none. */
    interpreter_id: ColumnType<string | null, string | null | undefined, string | null>
    starts_at: string
    ends_at: string
    duration_minutes: number
    /** requested, confirmed, declined, cancelled, completed. */
    status: string
    status_changed_at: string | null
    status_changed_by: string | null
    cancelled_by: string | null
    status_reason: string | null
    /** When the daily purge cleared status_reason. Null: not cleared. */
    status_reason_purged_at: ColumnType<string | null, string | null | undefined, string | null>
    created_date: Generated<string>
    updated_date: Generated<string>
}

/**
 * Staging rows from the multilingual institutions spreadsheet.
 * One row per sheet row. `raw` keeps every column keyed by header text.
 */
export interface InstitutionImportRowsTable {
    id: Generated<string>
    source_file: string
    sheet_name: string
    row_number: number
    /** green, red, yellow, none: the volunteer progress mark. */
    colour: string
    raw: ColumnType<Record<string, string>, string, string>
    /** staged, matched, created, needs_review, skipped. */
    outcome: ColumnType<string, string | undefined, string>
    reason: string | null
    /** place_id, maps_url, name_postal_code, phone. */
    match_method: string | null
    facility_id: string | null
    google_place_id: string | null
    warnings: ColumnType<string[], string | undefined, string>
    /** Registry, postal, and website checks for the row. */
    evidence: ColumnType<Record<string, unknown>, string | undefined, string>
    created_at: Generated<string>
    updated_at: Generated<string>
}

/** A facility that may take bookings. Booking roles and tabs open only here. */
export interface BookingPlansTable {
    facility_id: string
    source: 'backfill' | 'admin'
    created_by: string | null
    created_date: Generated<string>
}

/** A facility whose representative was verified. Its owner edits the listing. */
export interface FacilityVerificationsTable {
    facility_id: string
    source: 'claim' | 'admin'
    claim_id: string | null
    verified_by: string | null
    verified_at: Generated<string>
}

/** One person's request to manage one facility's listing (docs/listing-claims.md). */
export interface ListingClaimsTable {
    id: Generated<string>
    facility_id: string
    auth0_sub: string
    email: string
    status: Generated<string>
    claimant_name: string | null
    claimant_title: string | null
    attested_at: string | null
    email_domain_matched: Generated<boolean>
    contact_code_hash: string | null
    contact_code_attempts: Generated<number>
    contact_verified_at: string | null
    document_kind: string | null
    document_object_key: string | null
    document_content_type: string | null
    submitted_at: string | null
    decided_by: string | null
    decided_at: string | null
    decision_note: string | null
    created_date: Generated<string>
    updated_date: Generated<string>
}

/** A doctor's sign-in for their own profile, invited by a verified clinic's owner. */
export interface ProfessionalAccountsTable {
    id: Generated<string>
    hps_id: string
    invited_email: string
    invited_by: string
    invited_by_facility_id: string
    auth0_sub: string | null
    claimed_at: string | null
    license_number: string | null
    license_year: number | null
    license_status: Generated<string>
    license_submitted_at: string | null
    license_decided_by: string | null
    license_decided_at: string | null
    license_decision_note: string | null
    created_date: Generated<string>
}

/** An owner's or doctor's edit that waits for a moderator. */
export interface ListingChangeRequestsTable {
    id: Generated<string>
    facility_id: string | null
    hps_id: string | null
    changes: ColumnType<Record<string, unknown>, string, string>
    requested_by: string
    status: Generated<string>
    decided_by: string | null
    decided_at: string | null
    decision_note: string | null
    created_date: Generated<string>
}

/**
 * Database interface - combines all tables
 */
export interface Database {
    facilities: FacilitiesTable
    prefectures: PrefecturesTable
    cities: CitiesTable
    affiliations: AffiliationsTable
    affiliation_memberships: AffiliationMembershipsTable
    hps: HpsTable
    hps_facilities: HpsFacilitiesTable
    submissions: SubmissionsTable
    audit_logs: AuditLogsTable
    user: UserTable
    clinic_sites: ClinicSitesTable
    clinic_memberships: ClinicMembershipsTable
    clinic_site_languages: ClinicSiteLanguagesTable
    clinic_site_doctors: ClinicSiteDoctorsTable
    clinic_site_locales: ClinicSiteLocalesTable
    booking_settings: BookingSettingsTable
    booking_payment_settings: BookingPaymentSettingsTable
    booking_interpretation: BookingInterpretationTable
    booking_sms: BookingSmsTable
    booking_sms_verifications: BookingSmsVerificationsTable
    booking_patient_notices: BookingPatientNoticesTable
    clinic_interpreters: ClinicInterpretersTable
    clinic_interpreter_hours: ClinicInterpreterHoursTable
    booking_submissions: BookingSubmissionsTable
    booking_uploads: BookingUploadsTable
    clinic_availability_windows: ClinicAvailabilityWindowsTable
    clinic_weekly_hours: ClinicWeeklyHoursTable
    clinic_availability_closures: ClinicAvailabilityClosuresTable
    booking_appointments: BookingAppointmentsTable
    institution_import_rows: InstitutionImportRowsTable
    booking_plans: BookingPlansTable
    facility_verifications: FacilityVerificationsTable
    listing_claims: ListingClaimsTable
    professional_accounts: ProfessionalAccountsTable
    listing_change_requests: ListingChangeRequestsTable
}

/**
 * Enums from the database
 */
export type ActionTypeEnum = 'CREATE' | 'UPDATE' | 'DELETE'
export type ObjectTypeEnum = 'Facility' | 'HealthcareProfessional' | 'Submission'
export type SchemaVersionEnum = 'V1'
export type SubmissionStatusEnum = 'pending' | 'under_review' | 'approved' | 'rejected'

/** Submission status values as stored. GraphQL exposes them as isUnderReview, isApproved and isRejected. */
export const SUBMISSION_STATUS = {
    PENDING: 'pending',
    UNDER_REVIEW: 'under_review',
    APPROVED: 'approved',
    REJECTED: 'rejected'
} as const satisfies Record<string, SubmissionStatusEnum>

export type SubmissionKindEnum = 'listing' | 'correction'

/** Submission kind values as stored. GraphQL exposes them as SubmissionKind. */
export const SUBMISSION_KIND = {
    LISTING: 'listing',
    CORRECTION: 'correction'
} as const satisfies Record<string, SubmissionKindEnum>
