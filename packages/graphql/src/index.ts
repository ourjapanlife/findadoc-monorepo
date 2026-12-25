import type { GraphQLResolveInfo } from 'graphql';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
};

/** The type of action recorded in an audit log entry. */
export enum ActionType {
  /** A new entity was created. */
  Create = 'CREATE',
  /** An entity was deleted. */
  Delete = 'DELETE',
  /** An existing entity was modified. */
  Update = 'UPDATE'
}

/**
 * Which records a moderation list returns. Archived records are kept but hidden from the public.
 * Only ACTIVE is open to everyone. ARCHIVED and ALL need the scope to edit that kind of record.
 */
export enum ArchiveFilter {
  /** Records that are not archived. The default. */
  Active = 'ACTIVE',
  /** Active and archived records. */
  All = 'ALL',
  /** Only archived records. */
  Archived = 'ARCHIVED'
}

/** A record of a create, update, or delete action performed on an entity. */
export type AuditLog = {
  __typename?: 'AuditLog';
  /** The type of action that was performed (create, update, or delete). */
  actionType: ActionType;
  /** Unique identifier for this audit log entry. */
  id: Scalars['ID']['output'];
  /** JSON representation of the object after the action (null for deletes). */
  newValue?: Maybe<Scalars['String']['output']>;
  /** The type of object that was affected. */
  objectType: ObjectType;
  /** JSON representation of the object before the action (null for creates). */
  oldValue?: Maybe<Scalars['String']['output']>;
  /** The schema version used when this log entry was created. */
  schemaVersion: SchemaVersion;
  /** Identifier of the user or system that performed the action. */
  updatedBy: Scalars['String']['output'];
  /** ISO 8601 timestamp of when the action was performed. */
  updatedDate: Scalars['String']['output'];
};

/** A city with how many facilities are linked to it. */
export type AvailableCity = {
  __typename?: 'AvailableCity';
  city: City;
  facilityCount: Scalars['Int']['output'];
};

/** A prefecture with how many facilities have an address there. */
export type AvailablePrefecture = {
  __typename?: 'AvailablePrefecture';
  facilityCount: Scalars['Int']['output'];
  prefecture: Prefecture;
};

/** A specialty with how many professionals practice it and at how many facilities. */
export type AvailableSpecialty = {
  __typename?: 'AvailableSpecialty';
  /** Facilities with at least one of those professionals. This is what a specialty search returns. */
  facilityCount: Scalars['Int']['output'];
  professionalCount: Scalars['Int']['output'];
  specialty: Specialty;
};

export type BookingAnswerInput = {
  fieldId: Scalars['String']['input'];
  uploadId?: InputMaybe<Scalars['ID']['input']>;
  /** Scalar answer as text. FILE fields use uploadId instead. */
  value?: InputMaybe<Scalars['String']['input']>;
};

export type BookingAnswerView = {
  __typename?: 'BookingAnswerView';
  fieldId: Scalars['String']['output'];
  /** Site i18n key the form labels this answer with. Null for an answer the form no longer asks, such as age. */
  labelKey?: Maybe<Scalars['String']['output']>;
  value?: Maybe<Scalars['String']['output']>;
};

/** One appointment on the clinic calendar. */
export type BookingAppointment = {
  __typename?: 'BookingAppointment';
  bookingSubmissionId?: Maybe<Scalars['ID']['output']>;
  durationMinutes: Scalars['Int']['output'];
  endsAt: Scalars['String']['output'];
  facilityId?: Maybe<Scalars['ID']['output']>;
  id: Scalars['ID']['output'];
  /** The fullName answer, when the form asked for it. */
  patientName?: Maybe<Scalars['String']['output']>;
  /** The doctor schedule this visit holds time on. Null is clinic time. */
  practitionerId?: Maybe<Scalars['ID']['output']>;
  startsAt: Scalars['String']['output'];
  status: BookingAppointmentStatus;
};

/**
 * Appointment lifecycle. A submit creates REQUESTED, or PENDING_PAYMENT on a form that asks for a
 * payment method. Staff confirm or decline it, and may move a CONFIRMED visit back to PENDING_PAYMENT.
 * Staff or the patient may cancel. REQUESTED, PENDING_PAYMENT, and CONFIRMED hold the slot.
 */
export enum BookingAppointmentStatus {
  Cancelled = 'CANCELLED',
  Completed = 'COMPLETED',
  Confirmed = 'CONFIRMED',
  Declined = 'DECLINED',
  PendingPayment = 'PENDING_PAYMENT',
  Requested = 'REQUESTED'
}

/** A Japanese bank account type. The email shows 普通 or 当座. */
export enum BookingBankAccountType {
  Checking = 'CHECKING',
  Ordinary = 'ORDINARY'
}

export enum BookingCancelledBy {
  Clinic = 'CLINIC',
  Patient = 'PATIENT'
}

/** How the email tells a patient to pay by card (online consult v2 §3.3). */
export enum BookingCardPaymentMode {
  /** The email gives every patient the clinic's one https payment link. */
  FixedLink = 'FIXED_LINK',
  /** Staff send each patient a payment link by hand. The email says so. */
  SentByStaff = 'SENT_BY_STAFF'
}

/** A clinic the signed-in user may open in the booking dashboard. */
export type BookingClinic = {
  __typename?: 'BookingClinic';
  branding?: Maybe<ClinicBranding>;
  clinicName: Scalars['String']['output'];
  clinicSiteSlug?: Maybe<Scalars['String']['output']>;
  facilityId: Scalars['ID']['output'];
  /**
   * True when the user is an admin. An admin sets up clinic accounts: owners, staff, and
   * interpretation. Being an admin grants no booking access; only role does.
   */
  isAdmin: Scalars['Boolean']['output'];
  /**
   * Appointments still REQUESTED or PENDING_PAYMENT, waiting for the clinic to confirm or decline.
   * 0 when the user is not a member.
   */
  requestedCount: Scalars['Int']['output'];
  /**
   * The user's clinic membership here: OWNER or STAFF. Only a clinic member reads this clinic's
   * bookings, calendar, and settings, and only the owner changes settings and staff (#192).
   * Null when the user is not a member (an admin opening the clinic to set up its account).
   */
  role?: Maybe<ClinicMemberRole>;
  /**
   * True when the clinic offers a form that asks how the patient pays, so new visits
   * start as PENDING_PAYMENT. The staff list opens on that status only then.
   */
  takesPayment: Scalars['Boolean']['output'];
};

/** One column a clinic member may put in an export (#207). */
export type BookingExportColumn = {
  __typename?: 'BookingExportColumn';
  group: BookingExportColumnGroup;
  /** Send this id back in BookingExportInput.columns. */
  id: Scalars['ID']['output'];
  /** Site i18n key for the column heading. */
  labelKey: Scalars['String']['output'];
  /** Site i18n keys for the values this column can hold. Send their text in BookingExportInput.labels. */
  valueLabelKeys: Array<Scalars['String']['output']>;
};

/** Which part of the Export tab offers a column (#207). */
export enum BookingExportColumnGroup {
  /** A form answer that is not health information, such as the name or email. */
  Answer = 'ANSWER',
  /** About the request: id, status, times, doctor, languages, and whether a document was sent. */
  Booking = 'BOOKING',
  /** A form answer that is health information. The Export tab leaves these unchecked. */
  Medical = 'MEDICAL'
}

/** One export file (#207). The server builds it; nothing is stored. */
export type BookingExportFile = {
  __typename?: 'BookingExportFile';
  /** The file bytes, base64. */
  contentBase64: Scalars['String']['output'];
  contentType: Scalars['String']['output'];
  fileName: Scalars['String']['output'];
  rowCount: Scalars['Int']['output'];
  /** True when more requests matched than one file holds (1000). */
  truncated: Scalars['Boolean']['output'];
};

export enum BookingExportFormat {
  /** UTF-8 with a byte order mark, so Excel in Japan opens it without an import step. */
  Csv = 'CSV',
  /** An Excel workbook with one sheet. */
  Xlsx = 'XLSX'
}

export type BookingExportInput = {
  /** Column ids from bookingExportColumns, in file order. */
  columns: Array<Scalars['ID']['input']>;
  facilityId: Scalars['ID']['input'];
  format: BookingExportFormat;
  /** First Japan day of appointment start, YYYY-MM-DD. Send both from and to, or neither for all time. */
  from?: InputMaybe<Scalars['String']['input']>;
  /** Headings and values for the chosen columns. A missing heading prints the column id, a missing value the stored value. */
  labels: Array<BookingExportLabel>;
  /** en_US or ja_JP: which name a doctor and a language get in the file. */
  nameLocale: Locale;
  /** Last Japan day of appointment start, YYYY-MM-DD, inclusive. */
  to?: InputMaybe<Scalars['String']['input']>;
};

/** Text for one site i18n key, in the reader's language. The server has no site translations. */
export type BookingExportLabel = {
  key: Scalars['String']['input'];
  text: Scalars['String']['input'];
};

/**
 * How carefully an answer or upload must be retained.
 * IDENTITY_DOCUMENT covers insurance cards, eligibility certificates, マイナポータル insurance screenshots,
 * and the patient's photo. A My Number card or its number is never collected.
 */
export enum BookingFieldSensitivity {
  IdentityDocument = 'IDENTITY_DOCUMENT',
  Medical = 'MEDICAL',
  Standard = 'STANDARD'
}

/**
 * The intake form for one clinic.
 * Find a Doc owns the fields. The clinic owns allowed visit lengths.
 * clinicId in the URL is facilityId when the directory listing exists.
 */
export type BookingForm = {
  __typename?: 'BookingForm';
  /** Visit lengths the clinic offers, in minutes. Each value is 15, 30, 45, or 60. */
  allowedDurations: Array<Scalars['Int']['output']>;
  branding?: Maybe<ClinicBranding>;
  /** The clinic's English name. Every reader who is not Japanese sees this. */
  clinicName: Scalars['String']['output'];
  /** The clinic site's Japanese (ja-JP) name for Japanese readers, else clinicName. */
  clinicNameJa: Scalars['String']['output'];
  /** Hosted clinic page id. Null when the clinic has no Find a Doc landing. */
  clinicSiteId?: Maybe<Scalars['ID']['output']>;
  clinicSiteSlug?: Maybe<Scalars['String']['output']>;
  /** The offered length the Book page preselects. */
  defaultDuration: Scalars['Int']['output'];
  /** Directory facility id. The reusable Book URL uses this when present. */
  facilityId?: Maybe<Scalars['ID']['output']>;
  fields: Array<BookingFormField>;
  id: Scalars['ID']['output'];
  /**
   * What each interpreter covers, for the doctor list. A doctor who does not speak a chosen
   * language is listed when one interpreter covers every such language. Times come from
   * bookingAvailableStarts, which also checks each interpreter's hours and capacity.
   */
  interpreters: Array<BookingFormInterpreter>;
  /** Languages the clinic or one of its doctors speaks, for the patient's language filter. */
  languages: Array<Locale>;
  /** True when the clinic has interpretation on and at least one interpreter (#205). */
  offersInterpretation: Scalars['Boolean']['output'];
  /**
   * True when the patient may ask for SMS as well as email (#206). The contact step then shows
   * an "also send me text messages" box; when it is ticked the email is optional.
   */
  offersSms: Scalars['Boolean']['output'];
  /** Doctors at this clinic the patient may choose. */
  practitioners: Array<BookingPractitioner>;
  themePrimary?: Maybe<Scalars['String']['output']>;
  version: Scalars['Int']['output'];
};

/**
 * One input on a clinic booking form.
 * labelKey is the site i18n key when label is null. A CRM may set label per locale.
 */
export type BookingFormField = {
  __typename?: 'BookingFormField';
  accept?: Maybe<Scalars['String']['output']>;
  /** Site i18n key for a line under the field, such as why it is asked. */
  hintKey?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  label?: Maybe<Scalars['String']['output']>;
  labelKey: Scalars['String']['output'];
  /** NUMBER: the highest value. DATE: the latest date, in calendar years from today in Japan time. */
  max?: Maybe<Scalars['Float']['output']>;
  maxBytes?: Maybe<Scalars['Int']['output']>;
  maxLength?: Maybe<Scalars['Int']['output']>;
  /** NUMBER: the lowest value. DATE: the earliest date, in calendar years from today in Japan time. */
  min?: Maybe<Scalars['Float']['output']>;
  options?: Maybe<Array<BookingFormFieldOption>>;
  /** PHONE only. Null accepts a number from any country, stored as typed. */
  phoneRegion?: Maybe<BookingPhoneRegion>;
  placeholderKey?: Maybe<Scalars['String']['output']>;
  /** Required while the field is shown. A field hidden by showWhen is never required. */
  required: Scalars['Boolean']['output'];
  sensitivity: BookingFieldSensitivity;
  /** The field is shown, and its answer kept, only while this condition holds. */
  showWhen?: Maybe<BookingFormFieldCondition>;
  /** Groups fields into one step of the intake form. The site renders steps in first-seen order. */
  stepKey: Scalars['String']['output'];
  type: BookingFormFieldType;
};

/**
 * Shows a field only while another field's answer equals a value, or is one of several values.
 * anyOf lets one condition cover every choice of a select, such as any backup contact app.
 */
export type BookingFormFieldCondition = {
  __typename?: 'BookingFormFieldCondition';
  anyOf?: Maybe<Array<Scalars['String']['output']>>;
  equals?: Maybe<Scalars['String']['output']>;
  fieldId: Scalars['ID']['output'];
};

/** One choice on a SELECT booking field. */
export type BookingFormFieldOption = {
  __typename?: 'BookingFormFieldOption';
  label?: Maybe<Scalars['String']['output']>;
  labelKey: Scalars['String']['output'];
  value: Scalars['String']['output'];
};

/**
 * Field type on a clinic booking form.
 * A later CRM picks the fields; the web renderer stays generic.
 */
export enum BookingFormFieldType {
  /** A calendar date, sent as YYYY-MM-DD. min and max are whole calendar years from today in Japan time. */
  Date = 'DATE',
  Email = 'EMAIL',
  File = 'FILE',
  Number = 'NUMBER',
  Phone = 'PHONE',
  Select = 'SELECT',
  Text = 'TEXT',
  Textarea = 'TEXTAREA'
}

/** One interpreter as the Book page sees it: languages only. The label stays with staff. */
export type BookingFormInterpreter = {
  __typename?: 'BookingFormInterpreter';
  languages: Array<Locale>;
};

/** One intake form type a clinic may offer. Definitions are owned by Find a Doc. */
export type BookingFormType = {
  __typename?: 'BookingFormType';
  id: Scalars['ID']['output'];
  /** Site i18n key for the form name. */
  labelKey: Scalars['String']['output'];
  version: Scalars['Int']['output'];
};

/** The patient's paymentMethod answer, on forms that ask it. */
export enum BookingPaymentMethod {
  BankTransfer = 'BANK_TRANSFER',
  CreditCard = 'CREDIT_CARD',
  PayPay = 'PAY_PAY'
}

/**
 * How a clinic takes the initial fee, for the pending-payment email (online consult v2 §3.3, §3.4).
 * Clinic members read it. The clinic owner changes it. Clinic data, not patient data.
 */
export type BookingPaymentSettings = {
  __typename?: 'BookingPaymentSettings';
  bankAccountHolder?: Maybe<Scalars['String']['output']>;
  /** 1 to 8 digits. */
  bankAccountNumber?: Maybe<Scalars['String']['output']>;
  bankAccountType?: Maybe<BookingBankAccountType>;
  bankBranch?: Maybe<Scalars['String']['output']>;
  bankName?: Maybe<Scalars['String']['output']>;
  /** True when this user may change the settings. */
  canManage: Scalars['Boolean']['output'];
  cardMode: BookingCardPaymentMode;
  /** https only. Set when cardMode is FIXED_LINK. */
  cardUrl?: Maybe<Scalars['String']['output']>;
  facilityId: Scalars['ID']['output'];
  /** Whole yen. Null leaves the fee out of the email. */
  feeJpy?: Maybe<Scalars['Int']['output']>;
  /** True when the clinic uploaded a PayPay QR. */
  hasPayPayQr: Scalars['Boolean']['output'];
  /** A link that shows the QR for 5 minutes. Null when there is no QR. */
  payPayQrPreviewUrl?: Maybe<Scalars['String']['output']>;
};

/**
 * Country a PHONE answer must belong to.
 * JP accepts Japanese numbers only and stores them in domestic hyphenated form, such as 090-1234-5678.
 */
export enum BookingPhoneRegion {
  Jp = 'JP'
}

/** A doctor at a booking clinic. */
export type BookingPractitioner = {
  __typename?: 'BookingPractitioner';
  /**
   * True when the doctor has weekly hours or open windows of their own, and is
   * booked separately from other doctors. Otherwise they book on the clinic schedule.
   */
  hasOwnSchedule: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  names: Array<LocalizedName>;
  specialties: Array<Specialty>;
  spokenLanguages: Array<Locale>;
};

/** Clinic-chosen booking options. */
export type BookingSettings = {
  __typename?: 'BookingSettings';
  /** Visit lengths in minutes. Each value is 15, 30, 45, or 60. */
  allowedDurations: Array<Scalars['Int']['output']>;
  /** True when this user may turn offersInterpretation on or off. Clinic members may not. */
  canChangeInterpretation: Scalars['Boolean']['output'];
  /** True when this user may turn offersSms on or off. Clinic members may not. */
  canChangeSms: Scalars['Boolean']['output'];
  /** Languages the clinic lists: its own, its doctors', and its interpreters'. */
  clinicLanguages: Array<Locale>;
  /** The offered length the Book page preselects. */
  defaultDuration: Scalars['Int']['output'];
  facilityId: Scalars['ID']['output'];
  /** Intake forms the clinic offers. The first is the default. */
  formDefinitionIds: Array<Scalars['String']['output']>;
  /**
   * Intake forms this user may offer at this clinic. The online consult form is limited to
   * preview clinic sites, clinics that already offer it, and a clinic owner who is also an admin,
   * until its answers have a purge path.
   */
  offerableFormDefinitionIds: Array<Scalars['String']['output']>;
  /** The clinic may use interpreters (#205). Admins turn it on; it is meant to be a paid add-on. */
  offersInterpretation: Scalars['Boolean']['output'];
  /** Patients may ask for SMS as well as email (#206). Admins turn it on; it is meant to be a paid add-on. */
  offersSms: Scalars['Boolean']['output'];
};

/** A code was texted. Pass verificationId and the code to submitBooking before expiresAt. */
export type BookingSmsCode = {
  __typename?: 'BookingSmsCode';
  /** ISO 8601 UTC. */
  expiresAt: Scalars['String']['output'];
  verificationId: Scalars['ID']['output'];
};

/** Read-only staff detail. Scalar answers only; files are separate download links. */
export type BookingSubmissionDetail = {
  __typename?: 'BookingSubmissionDetail';
  answers: Array<BookingAnswerView>;
  /**
   * When the patient's answers were erased (#212): 90 days after the visit, or at a cancel
   * or decline. answers is empty from then on. Null while the answers are kept.
   */
  answersPurgedAt?: Maybe<Scalars['String']['output']>;
  appointmentId?: Maybe<Scalars['ID']['output']>;
  appointmentStatus?: Maybe<BookingAppointmentStatus>;
  cancelledBy?: Maybe<BookingCancelledBy>;
  clinicName: Scalars['String']['output'];
  clinicSiteId?: Maybe<Scalars['ID']['output']>;
  clinicSiteSlug?: Maybe<Scalars['String']['output']>;
  createdDate: Scalars['String']['output'];
  endsAt?: Maybe<Scalars['String']['output']>;
  facilityId?: Maybe<Scalars['ID']['output']>;
  formDefinitionId: Scalars['String']['output'];
  formVersion: Scalars['Int']['output'];
  id: Scalars['ID']['output'];
  /** The staff label of the interpreter this visit holds (#205). Null: none. */
  interpreterLabel?: Maybe<Scalars['String']['output']>;
  locale: Scalars['String']['output'];
  /** The paymentMethod answer. Null when the form did not ask. */
  paymentMethod?: Maybe<BookingPaymentMethod>;
  practitionerId?: Maybe<Scalars['ID']['output']>;
  /** The chosen or assigned doctor's names. Empty when no doctor was named. */
  practitionerNames: Array<LocalizedName>;
  service?: Maybe<Scalars['String']['output']>;
  /** The patient asked for SMS as well as email (#206). Then there may be no email answer. */
  smsOptIn: Scalars['Boolean']['output'];
  /** Languages the patient asked for. */
  spokenLanguages: Array<Locale>;
  startsAt?: Maybe<Scalars['String']['output']>;
  status: BookingSubmissionStatus;
  /** Reason staff or the patient gave for a decline or cancel. */
  statusReason?: Maybe<Scalars['String']['output']>;
  /**
   * When the daily purge cleared statusReason (#236): 90 days after the visit, or after the
   * cancel or decline. Null: not cleared.
   */
  statusReasonPurgedAt?: Maybe<Scalars['String']['output']>;
  updatedDate: Scalars['String']['output'];
  uploads: Array<BookingUploadView>;
};

/** Staff list row. Identity files are never inlined; use bookingUploadDownloadUrl. */
export type BookingSubmissionListItem = {
  __typename?: 'BookingSubmissionListItem';
  appointmentId?: Maybe<Scalars['ID']['output']>;
  appointmentStatus?: Maybe<BookingAppointmentStatus>;
  clinicName: Scalars['String']['output'];
  clinicSiteId?: Maybe<Scalars['ID']['output']>;
  clinicSiteSlug?: Maybe<Scalars['String']['output']>;
  createdDate: Scalars['String']['output'];
  endsAt?: Maybe<Scalars['String']['output']>;
  facilityId?: Maybe<Scalars['ID']['output']>;
  formDefinitionId: Scalars['String']['output'];
  formVersion: Scalars['Int']['output'];
  hasIdentityUploads: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  locale: Scalars['String']['output'];
  patientName?: Maybe<Scalars['String']['output']>;
  /** The paymentMethod answer. Null when the form did not ask. */
  paymentMethod?: Maybe<BookingPaymentMethod>;
  startsAt?: Maybe<Scalars['String']['output']>;
  status: BookingSubmissionStatus;
  updatedDate: Scalars['String']['output'];
};

/** Result of a patient booking submission. No medical free-text is returned. */
export type BookingSubmissionResult = {
  __typename?: 'BookingSubmissionResult';
  appointmentId?: Maybe<Scalars['ID']['output']>;
  /**
   * The status the visit starts in. PENDING_PAYMENT on a form that asks for a payment method:
   * the confirmation screen then says the visit is not confirmed until the clinic has the payment.
   */
  appointmentStatus?: Maybe<BookingAppointmentStatus>;
  clinicSiteId?: Maybe<Scalars['ID']['output']>;
  createdDate: Scalars['String']['output'];
  facilityId?: Maybe<Scalars['ID']['output']>;
  id: Scalars['ID']['output'];
  /**
   * The private token for the book app's /manage#{token} link, returned once to the submitter.
   * The same link is in the confirmation email, which may not arrive (SES sandbox, typo).
   */
  manageToken?: Maybe<Scalars['String']['output']>;
  status: BookingSubmissionStatus;
};

export type BookingSubmissionSearchFilters = {
  appointmentStatus?: InputMaybe<BookingAppointmentStatus>;
  clinicSiteId?: InputMaybe<Scalars['ID']['input']>;
  facilityId?: InputMaybe<Scalars['ID']['input']>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  offset?: InputMaybe<Scalars['Int']['input']>;
  orderBy?: InputMaybe<Array<OrderBy>>;
};

/** Whether the request emails went out. The visit itself is BookingAppointmentStatus. */
export enum BookingSubmissionStatus {
  FailedNotify = 'FAILED_NOTIFY',
  Notified = 'NOTIFIED',
  Received = 'RECEIVED'
}

/** How the browser should open a booking upload. */
export enum BookingUploadDisposition {
  /** Save the file. */
  Attachment = 'ATTACHMENT',
  /** Show the file in the browser. */
  Inline = 'INLINE'
}

export type BookingUploadDownloadUrl = {
  __typename?: 'BookingUploadDownloadUrl';
  downloadUrl: Scalars['String']['output'];
  expiresAt: Scalars['String']['output'];
  uploadId: Scalars['ID']['output'];
};

export type BookingUploadHeader = {
  __typename?: 'BookingUploadHeader';
  name: Scalars['String']['output'];
  value: Scalars['String']['output'];
};

/** A pending upload slot. The browser PUTs the file to uploadUrl, then submits the booking. */
export type BookingUploadUrl = {
  __typename?: 'BookingUploadUrl';
  expiresAt: Scalars['String']['output'];
  headers: Array<BookingUploadHeader>;
  objectKey: Scalars['String']['output'];
  uploadId: Scalars['ID']['output'];
  uploadUrl: Scalars['String']['output'];
};

export type BookingUploadView = {
  __typename?: 'BookingUploadView';
  byteSize?: Maybe<Scalars['Int']['output']>;
  contentType: Scalars['String']['output'];
  fieldId: Scalars['String']['output'];
  fileName: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  purgedAt?: Maybe<Scalars['String']['output']>;
  retainUntil?: Maybe<Scalars['String']['output']>;
  sensitivity: BookingFieldSensitivity;
};

export type CancelBookingByTokenInput = {
  reason?: InputMaybe<Scalars['String']['input']>;
  /** The private token from the confirmation email link. */
  token: Scalars['String']['input'];
};

/**
 * A service a facility offers that is not a medical department. A moderator records one only from the
 * clinic's own site or a call. Each service counts toward one or more SpecialtyCategory care areas.
 */
export enum CareService {
  /** Abortion, performed by a doctor designated under the Maternal Health Act (母体保護法指定医). */
  Abortion = 'ABORTION',
  /** Contraception, such as the pill or an IUD. */
  Contraception = 'CONTRACEPTION',
  /** Doxycycline post-exposure prophylaxis for bacterial STIs (doxy-PEP). */
  DoxyPep = 'DOXY_PEP',
  /** Emergency contraception. */
  EmergencyContraception = 'EMERGENCY_CONTRACEPTION',
  /** Gender-affirming care. */
  GenderAffirmingCare = 'GENDER_AFFIRMING_CARE',
  /** Ongoing HIV care and treatment. */
  HivCare = 'HIV_CARE',
  /** Post-exposure prophylaxis (PEP). */
  Pep = 'PEP',
  /** HIV pre-exposure prophylaxis (PrEP). */
  Prep = 'PREP',
  /** Testing for sexually transmitted infections. */
  StiTesting = 'STI_TESTING'
}

/** A search city owned by one prefecture. The same English slug may exist in two prefectures. */
export type City = {
  __typename?: 'City';
  /** Optional Google place id. Display fields are not stored here. */
  googlePlaceId?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  /** Six-digit national local-government code. A register refresh matches on this. */
  localGovernmentCode: Scalars['String']['output'];
  /** English name with no City or Ward suffix. */
  nameEn: Scalars['String']['output'];
  /** Japanese name, keeping 区, 市, 町, or 村. */
  nameJa: Scalars['String']['output'];
  prefecture: Prefecture;
  /** Unique within the prefecture. Tokyo Chuo and Yamanashi Chuo are both chuo. */
  slug: Scalars['String']['output'];
};

/** A live Places city suggestion. Only placeId may be stored, and only on the matched city. */
export type CitySuggestion = {
  __typename?: 'CitySuggestion';
  /** Our city when the suggestion maps onto exactly one municipality. */
  city?: Maybe<City>;
  /** Live suggestion text. Not a stored field. */
  label: Scalars['String']['output'];
  /** Google place id for the suggested city. */
  placeId: Scalars['String']['output'];
};

/** A dated range with no open time: a holiday, a day off, or one closed weekly block. */
export type ClinicAvailabilityClosure = {
  __typename?: 'ClinicAvailabilityClosure';
  createdDate: Scalars['String']['output'];
  endsAt: Scalars['String']['output'];
  facilityId: Scalars['ID']['output'];
  id: Scalars['ID']['output'];
  /** Null closes the whole clinic, every doctor included. */
  practitionerId?: Maybe<Scalars['ID']['output']>;
  reason?: Maybe<Scalars['String']['output']>;
  startsAt: Scalars['String']['output'];
};

/** Staff-painted availability. Boundaries are 30-minute aligned. */
export type ClinicAvailabilityWindow = {
  __typename?: 'ClinicAvailabilityWindow';
  clinicSiteId?: Maybe<Scalars['ID']['output']>;
  createdDate: Scalars['String']['output'];
  endsAt: Scalars['String']['output'];
  facilityId?: Maybe<Scalars['ID']['output']>;
  id: Scalars['ID']['output'];
  /** Null is the clinic's own schedule. */
  practitionerId?: Maybe<Scalars['ID']['output']>;
  startsAt: Scalars['String']['output'];
};

/**
 * How a clinic with a hosted clinic page brands its booking pages and dashboard (online consult v2 §4).
 * Read from clinic_sites.theme. Null on a clinic with no clinic page, or a draft one: those pages keep
 * the Find a Doc header.
 */
export type ClinicBranding = {
  __typename?: 'ClinicBranding';
  /** theme.displayName, or the clinic name. Alt text for the logo, and the header when there is no wordmark. */
  displayName: Scalars['String']['output'];
  /** A static site path such as /clinic-landings/{slug}/logo.svg. Shown instead of the wordmark when set. */
  logoPath?: Maybe<Scalars['String']['output']>;
  /** Brand color as #RRGGBB. Null keeps the Find a Doc primary. */
  primary?: Maybe<Scalars['String']['output']>;
  wordmark?: Maybe<ClinicWordmark>;
};

/**
 * An interpreter, team, or phone service at a clinic (#205). docs/booking-interpretation.md.
 * Each empty field means "all": every clinic language, every open time, no limit.
 */
export type ClinicInterpreter = {
  __typename?: 'ClinicInterpreter';
  /** Visits at once. Null: no limit. */
  capacity?: Maybe<Scalars['Int']['output']>;
  facilityId: Scalars['ID']['output'];
  /** When this interpreter works, in Japan time. Empty: whenever the clinic is open. */
  hours: Array<ClinicInterpreterHours>;
  id: Scalars['ID']['output'];
  /** Staff-facing, such as "Nepali line". Patients never see it. */
  label: Scalars['String']['output'];
  /** Null: every language the clinic lists. */
  languages?: Maybe<Array<Locale>>;
};

export type ClinicInterpreterHours = {
  __typename?: 'ClinicInterpreterHours';
  endMinute: Scalars['Int']['output'];
  /** Minutes after midnight JST, on a 30-minute boundary. */
  startMinute: Scalars['Int']['output'];
  /** ISO weekday: 1 is Monday, 7 is Sunday. */
  weekday: Scalars['Int']['output'];
};

/** A person invited to, or signed in to, one clinic's booking dashboard. */
export type ClinicMember = {
  __typename?: 'ClinicMember';
  /** True after the invited person signed in with that verified email. */
  claimed: Scalars['Boolean']['output'];
  createdDate: Scalars['String']['output'];
  email?: Maybe<Scalars['String']['output']>;
  facilityId: Scalars['ID']['output'];
  id: Scalars['ID']['output'];
  role: ClinicMemberRole;
};

/** OWNER also manages members and booking settings. STAFF reads bookings and edits the calendar. */
export enum ClinicMemberRole {
  Owner = 'OWNER',
  Staff = 'STAFF'
}

/**
 * An account linked to a hosted clinic. Not returned by the public page query.
 * A future CRM authorizes appointments and patients with this row.
 */
export type ClinicMembership = {
  __typename?: 'ClinicMembership';
  clinicSiteId: Scalars['ID']['output'];
  createdDate: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  role: ClinicMembershipRole;
  userId: Scalars['ID']['output'];
};

/** Role of an account on a hosted clinic. Owner manages the clinic. Staff uses the future CRM. */
export enum ClinicMembershipRole {
  Owner = 'OWNER',
  Staff = 'STAFF'
}

/** One block of a clinic's or doctor's week. Interpreter hours use ClinicWeeklyHoursInput and repeat every week. */
export type ClinicScheduleHoursInput = {
  endMinute: Scalars['Int']['input'];
  /** Null repeats every week. */
  repeat?: InputMaybe<HoursRepeatInput>;
  startMinute: Scalars['Int']['input'];
  weekday: Scalars['Int']['input'];
};

/**
 * A clinic-owned page. id is the id accounts and a future CRM attach to.
 * facilityId is the directory listing, null until that facility exists.
 */
export type ClinicSite = {
  __typename?: 'ClinicSite';
  doctors: Array<ClinicSiteDoctor>;
  facilityId?: Maybe<Scalars['ID']['output']>;
  heroPath: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  languages: Array<ClinicSiteLanguage>;
  locales: Array<ClinicSiteLocale>;
  shareImagePath: Scalars['String']['output'];
  slug: Scalars['String']['output'];
  status: ClinicSiteStatus;
  theme: ClinicSiteTheme;
};

export type ClinicSiteCase = {
  __typename?: 'ClinicSiteCase';
  detail: Scalars['String']['output'];
  title: Scalars['String']['output'];
};

/**
 * A doctor shown on the hosted page.
 * hpId is the directory professional once that record exists.
 */
export type ClinicSiteDoctor = {
  __typename?: 'ClinicSiteDoctor';
  hpId?: Maybe<Scalars['ID']['output']>;
  id: Scalars['ID']['output'];
  imagePath: Scalars['String']['output'];
  nameEn: Scalars['String']['output'];
  nameJa: Scalars['String']['output'];
  objectPosition: Scalars['String']['output'];
};

export type ClinicSiteDoctorCopy = {
  __typename?: 'ClinicSiteDoctorCopy';
  alt: Scalars['String']['output'];
  paragraphs: Array<Scalars['String']['output']>;
  role: Scalars['String']['output'];
  tag: Scalars['String']['output'];
};

/** A language the clinic consults in. This is not a site UI locale. */
export type ClinicSiteLanguage = {
  __typename?: 'ClinicSiteLanguage';
  bcp47: Scalars['String']['output'];
  code: Scalars['String']['output'];
  native: Scalars['String']['output'];
};

/** The hosted page in one site locale. */
export type ClinicSiteLocale = {
  __typename?: 'ClinicSiteLocale';
  about: Array<Scalars['String']['output']>;
  aboutEyebrow: Scalars['String']['output'];
  aboutTitle: Scalars['String']['output'];
  badgeDetail: Scalars['String']['output'];
  badgeTitle: Scalars['String']['output'];
  book: Scalars['String']['output'];
  bookEyebrow: Scalars['String']['output'];
  bookLead: Scalars['String']['output'];
  bookNote: Scalars['String']['output'];
  bookTitle: Scalars['String']['output'];
  cases: Array<ClinicSiteCase>;
  casesEyebrow: Scalars['String']['output'];
  casesLead: Scalars['String']['output'];
  casesTitle: Scalars['String']['output'];
  ctaButton: Scalars['String']['output'];
  ctaLead: Scalars['String']['output'];
  ctaTitle: Scalars['String']['output'];
  description: Scalars['String']['output'];
  doctorCopy: Array<ClinicSiteDoctorCopy>;
  doctorsEyebrow: Scalars['String']['output'];
  doctorsTitle: Scalars['String']['output'];
  emergency: Scalars['String']['output'];
  fees: Array<Scalars['String']['output']>;
  feesEyebrow: Scalars['String']['output'];
  feesLead: Scalars['String']['output'];
  feesLink: Scalars['String']['output'];
  feesTitle: Scalars['String']['output'];
  flowEyebrow: Scalars['String']['output'];
  flowTitle: Scalars['String']['output'];
  heroAlt: Scalars['String']['output'];
  heroBadge: Scalars['String']['output'];
  heroLead: Scalars['String']['output'];
  heroNote: Scalars['String']['output'];
  heroTitleBefore: Scalars['String']['output'];
  heroTitleHighlight: Scalars['String']['output'];
  highlights: Array<Scalars['String']['output']>;
  includedLabel: Scalars['String']['output'];
  locale: Scalars['String']['output'];
  name: Scalars['String']['output'];
  navCases: Scalars['String']['output'];
  navDoctors: Scalars['String']['output'];
  navFees: Scalars['String']['output'];
  navFlow: Scalars['String']['output'];
  noticeEyebrow: Scalars['String']['output'];
  noticeLead: Scalars['String']['output'];
  noticeTitle: Scalars['String']['output'];
  notices: Array<ClinicSiteNotice>;
  plans: Array<ClinicSitePlan>;
  rangeLabel: Scalars['String']['output'];
  referralNote: Scalars['String']['output'];
  sectionNavLabel: Scalars['String']['output'];
  seeFees: Scalars['String']['output'];
  steps: Array<ClinicSiteStep>;
};

export type ClinicSiteNotice = {
  __typename?: 'ClinicSiteNotice';
  detail: Scalars['String']['output'];
  feesLink?: Maybe<Scalars['Boolean']['output']>;
  title: Scalars['String']['output'];
};

export type ClinicSitePlan = {
  __typename?: 'ClinicSitePlan';
  amount: Scalars['String']['output'];
  note: Scalars['String']['output'];
};

/**
 * Whether a hosted clinic page is a draft, a showcase, or published.
 * Drafts are hidden from the public queries.
 */
export enum ClinicSiteStatus {
  Draft = 'DRAFT',
  Preview = 'PREVIEW',
  Published = 'PUBLISHED'
}

export type ClinicSiteStep = {
  __typename?: 'ClinicSiteStep';
  detail: Scalars['String']['output'];
  title: Scalars['String']['output'];
};

/** Enough of a hosted clinic to redirect its directory address to the clean link. */
export type ClinicSiteSummary = {
  __typename?: 'ClinicSiteSummary';
  facilityId?: Maybe<Scalars['ID']['output']>;
  id: Scalars['ID']['output'];
  /**
   * Site locales the clinic has page copy for, sorted. The page, its generated
   * HTML, the sitemap, and hreflang offer only these.
   */
  localeCodes: Array<Scalars['String']['output']>;
  shareImagePath: Scalars['String']['output'];
  slug: Scalars['String']['output'];
  status: ClinicSiteStatus;
};

/**
 * Brand color for a hosted clinic. A later picker writes `primary`.
 * The page turns it into the theme primary. Null keeps the Find a Doc primary.
 */
export type ClinicSiteTheme = {
  __typename?: 'ClinicSiteTheme';
  primary?: Maybe<Scalars['String']['output']>;
};

/**
 * One usual opening block in Japan time. Open starts are weekly hours plus painted
 * windows, minus closures, minus held appointments.
 */
export type ClinicWeeklyHours = {
  __typename?: 'ClinicWeeklyHours';
  /** Minutes after midnight JST, on a 30-minute boundary. At most 1440. */
  endMinute: Scalars['Int']['output'];
  facilityId: Scalars['ID']['output'];
  id: Scalars['ID']['output'];
  /** Null is the clinic's own schedule. */
  practitionerId?: Maybe<Scalars['ID']['output']>;
  /** Which weeks the block applies to (#203). */
  repeat: HoursRepeat;
  /** Minutes after midnight JST, on a 30-minute boundary. */
  startMinute: Scalars['Int']['output'];
  /** ISO weekday: 1 is Monday, 7 is Sunday. */
  weekday: Scalars['Int']['output'];
};

export type ClinicWeeklyHoursInput = {
  endMinute: Scalars['Int']['input'];
  startMinute: Scalars['Int']['input'];
  weekday: Scalars['Int']['input'];
};

/** Clinic wordmark text (online consult v2 §4). Japanese pages show ja; every other locale shows en. */
export type ClinicWordmark = {
  __typename?: 'ClinicWordmark';
  en?: Maybe<Scalars['String']['output']>;
  ja?: Maybe<Scalars['String']['output']>;
};

/** Contact information for a facility. */
export type Contact = {
  __typename?: 'Contact';
  /**
   * Physical mailing address.
   * Null on an online facility (no street address).
   */
  address?: Maybe<PhysicalAddress>;
  /** Email address. */
  email?: Maybe<Scalars['String']['output']>;
  /** Google Maps URL for the facility location. Empty on an online facility. */
  googleMapsUrl: Scalars['String']['output'];
  /** Phone number. */
  phone: Scalars['String']['output'];
  /** Website URL. */
  website?: Maybe<Scalars['String']['output']>;
};

/** Input for providing contact information. */
export type ContactInput = {
  /**
   * Physical mailing address.
   * Required for a normal facility. Omit for an online facility.
   */
  address?: InputMaybe<PhysicalAddressInput>;
  /** Email address. */
  email?: InputMaybe<Scalars['String']['input']>;
  /** Google Maps URL for the facility location. Omit or empty for an online facility. */
  googleMapsUrl?: InputMaybe<Scalars['String']['input']>;
  /** Phone number. */
  phone: Scalars['String']['input'];
  /** Website URL. */
  website?: InputMaybe<Scalars['String']['input']>;
};

/** How the visitor knows. A fixed label, never personal data. */
export enum CorrectionReporterRelation {
  Called = 'CALLED',
  Patient = 'PATIENT',
  Staff = 'STAFF',
  Website = 'WEBSITE'
}

export type CreateBookingUploadUrlInput = {
  byteSize?: InputMaybe<Scalars['Int']['input']>;
  /** Facility id, clinic site id, or clinic site slug. */
  clinicSiteId: Scalars['ID']['input'];
  contentType: Scalars['String']['input'];
  fieldId: Scalars['String']['input'];
  fileName: Scalars['String']['input'];
  /** The form the file belongs to. Defaults to the clinic's default form. */
  formDefinitionId?: InputMaybe<Scalars['String']['input']>;
};

export type CreateClinicAvailabilityClosureInput = {
  /** Facility id, clinic site id, or clinic site slug. */
  clinicId: Scalars['ID']['input'];
  /** Snapped up to 30 minutes. ISO 8601 UTC. At most 62 days after startsAt. */
  endsAt: Scalars['String']['input'];
  /** A doctor at this clinic. Null closes the whole clinic. */
  practitionerId?: InputMaybe<Scalars['ID']['input']>;
  reason?: InputMaybe<Scalars['String']['input']>;
  /** Snapped down to 30 minutes. ISO 8601 UTC. */
  startsAt: Scalars['String']['input'];
};

export type CreateClinicAvailabilityWindowInput = {
  clinicSiteId: Scalars['ID']['input'];
  endsAt: Scalars['String']['input'];
  /** A doctor at this clinic. Null paints clinic time. */
  practitionerId?: InputMaybe<Scalars['ID']['input']>;
  startsAt: Scalars['String']['input'];
};

/** Input for creating a new facility. */
export type CreateFacilityInput = {
  /** Visitor note in English, at most 1000 characters. Send with additionalInfoJa. */
  additionalInfoEn?: InputMaybe<Scalars['String']['input']>;
  /** Visitor note in Japanese, at most 1000 characters. Send with additionalInfoEn. */
  additionalInfoJa?: InputMaybe<Scalars['String']['input']>;
  /** Services from the controlled list, each once. Omit or send [] for unknown. */
  careServices?: InputMaybe<Array<CareService>>;
  /** Id of a city in the vocabulary. Publishing under a city requires this. */
  cityId?: InputMaybe<Scalars['ID']['input']>;
  /** Contact information for the facility. */
  contact: ContactInput;
  /** Google place id. Optional, and not a Places payload. */
  googlePlaceId?: InputMaybe<Scalars['String']['input']>;
  /** IDs of healthcare professionals to associate with this facility. */
  healthcareProfessionalIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Omit to leave it unknown. */
  japaneseInsurance?: InputMaybe<JapaneseInsurance>;
  /** Optional. A link, or a short note such as a call to the clinic. At most 500 characters. */
  japaneseInsuranceSource?: InputMaybe<Scalars['String']['input']>;
  /**
   * Latitude for map placement.
   * Required for a normal facility (a real pin, not 0). Omit for an online facility; stored as null.
   */
  mapLatitude?: InputMaybe<Scalars['Float']['input']>;
  /**
   * Longitude for map placement.
   * Required for a normal facility (a real pin, not 0). Omit for an online facility; stored as null.
   */
  mapLongitude?: InputMaybe<Scalars['Float']['input']>;
  /** Name of the facility in English. */
  nameEn: Scalars['String']['input'];
  /** Name of the facility in Japanese. */
  nameJa: Scalars['String']['input'];
  /**
   * Optional. Set true only for an online facility with no street address.
   * Omit or false for a normal facility. Defaults to false.
   * When true, address, city, and map may be omitted.
   */
  online?: InputMaybe<Scalars['Boolean']['input']>;
  /** Opening hours from the clinic's site or a call, never from Places. Omit or send [] for unknown. */
  openingHours?: InputMaybe<Array<OpeningHoursInput>>;
  /** Payment types and brands from the controlled list. Each type once. An empty list is unknown. */
  paymentOptions?: InputMaybe<Array<PaymentOptionsInput>>;
  /** Where this facility record came from. */
  source?: InputMaybe<FacilitySource>;
  /** Published languages this facility advertises. Does not create a professional. */
  supportedLanguages?: InputMaybe<Array<Locale>>;
  /** CONFIRMED requires cityId. Omit this to leave an unresolved facility as UNVERIFIED_LOCATION. */
  verificationStatus?: InputMaybe<FacilityVerificationStatus>;
};

/** Input for creating a new healthcare professional. */
export type CreateHealthcareProfessionalInput = {
  /** Free-text notes or instructions for patients. */
  additionalInfoForPatients?: InputMaybe<Scalars['String']['input']>;
  /** Academic or professional degrees held. */
  degrees?: InputMaybe<Array<Degree>>;
  /** IDs of facilities where this professional practices. */
  facilityIds: Array<Scalars['ID']['input']>;
  /** Gender from a source (#224). Omit it for UNKNOWN. */
  gender?: InputMaybe<Gender>;
  /** Localized names (e.g. English and Japanese). */
  names: Array<LocalizedNameInput>;
  /** Medical specialties practiced. */
  specialties?: InputMaybe<Array<Specialty>>;
  /** Languages the professional speaks. */
  spokenLanguages?: InputMaybe<Array<Locale>>;
};

export type CreateListingClaimDocumentUploadUrlInput = {
  /** Bytes, 1 to 8 MB. */
  byteSize: Scalars['Int']['input'];
  claimId: Scalars['ID']['input'];
  /** application/pdf, image/jpeg, or image/png. */
  contentType: Scalars['String']['input'];
};

export type CreatePaymentQrUploadUrlInput = {
  /** Up to 1 MB (1048576 bytes). */
  byteSize: Scalars['Int']['input'];
  /** image/png, image/jpeg, or image/webp. */
  contentType: Scalars['String']['input'];
  facilityId: Scalars['ID']['input'];
};

/** Input for creating a new community submission. */
export type CreateSubmissionInput = {
  /** A facility from the directory where the professional works. */
  facilityId?: InputMaybe<Scalars['ID']['input']>;
  /**
   * Google Maps URL for the facility. A submission names its facility with googleMapsUrl,
   * facilityId, or both, or with onlineClinicWebsite alone.
   */
  googleMapsUrl?: InputMaybe<Scalars['String']['input']>;
  /** Name of the healthcare professional being submitted. */
  healthcareProfessionalName?: InputMaybe<Scalars['String']['input']>;
  /** Optional notes from the submitter. */
  notes?: InputMaybe<Scalars['String']['input']>;
  /**
   * The https website of an online-only clinic run from Japan, when the professional works there and
   * it is not in the directory. Not with googleMapsUrl or facilityId. Stored on the draft facility,
   * which is marked online.
   */
  onlineClinicWebsite?: InputMaybe<Scalars['String']['input']>;
  /** Languages spoken by the healthcare professional. */
  spokenLanguages?: InputMaybe<Array<Locale>>;
};

/** Input for creating a new user. */
export type CreateUserInput = {
  /** Display name shown in the UI. */
  displayName?: InputMaybe<Scalars['String']['input']>;
  /** URL of the user's profile picture. */
  profilePicUrl?: InputMaybe<Scalars['String']['input']>;
};

/** Auth roles and scopes for the GraphQL caller, as evaluated by the API (JWT + role mapping + production rules). */
export type CurrentUserAccess = {
  __typename?: 'CurrentUserAccess';
  /** Effective scopes used for API authorization (merged and filtered). */
  effectiveScopes: Array<Scalars['String']['output']>;
  /** Space-delimited OAuth scopes from the access token `scope` claim. */
  jwtScopes: Array<Scalars['String']['output']>;
  /** Application roles: Admin, Moderator, and so on from the token, plus FacilityOwner and FacilityStaff from claimed clinic memberships. */
  roles: Array<Scalars['String']['output']>;
};

export type DecideListingChangeRequestInput = {
  approve: Scalars['Boolean']['input'];
  /** Required for an approved address change: the city from the vocabulary (city-rules.md). */
  cityId?: InputMaybe<Scalars['ID']['input']>;
  /** Required to reject, up to 1,000 characters. */
  note?: InputMaybe<Scalars['String']['input']>;
  requestId: Scalars['ID']['input'];
};

export type DecideListingClaimInput = {
  approve: Scalars['Boolean']['input'];
  claimId: Scalars['ID']['input'];
  /** Required to reject, up to 1,000 characters. The claimant sees it. */
  note?: InputMaybe<Scalars['String']['input']>;
};

export type DecideProfessionalLicenseInput = {
  accountId: Scalars['ID']['input'];
  /** Required to reject, up to 1,000 characters. The doctor sees it. */
  note?: InputMaybe<Scalars['String']['input']>;
  verified: Scalars['Boolean']['input'];
};

/** Academic or professional degrees held by healthcare professionals. */
export enum Degree {
  /** Certified Nurse Midwife */
  Cnm = 'CNM',
  /** Doctor of Chiropractic */
  Dc = 'DC',
  /** Doctor of Dental Surgery */
  Dds = 'DDS',
  /** Doctor of Dental Medicine */
  Dmd = 'DMD',
  /** Doctor of Nursing Practice */
  Dnp = 'DNP',
  /** Doctor of Osteopathic Medicine */
  Do = 'DO',
  /** Doctor of Podiatric Medicine */
  Dpm = 'DPM',
  /** Doctor of Physical Therapy */
  Dpt = 'DPT',
  /** Doctor of Social Work */
  Dsw = 'DSW',
  /** Doctor of Science */
  DSc = 'DSc',
  /** Doctor of Veterinary Medicine */
  Dvm = 'DVM',
  /** Doctor of Education */
  EdD = 'EdD',
  /** Medical Doctor */
  Md = 'MD',
  /** Master of Public Health */
  Mph = 'MPH',
  /** Nurse Practitioner */
  Np = 'NP',
  /** Doctor of Optometry */
  Od = 'OD',
  /** Physician Assistant */
  Pa = 'PA',
  /** Doctor of Philosophy */
  PhD = 'PhD',
  /** Doctor of Pharmacy */
  PharmD = 'PharmD',
  /** Doctor of Psychology */
  PsyD = 'PsyD'
}

/** Result returned from delete mutations indicating success or failure. */
export type DeleteResult = {
  __typename?: 'DeleteResult';
  /** Whether the delete operation completed successfully. */
  isSuccessful: Scalars['Boolean']['output'];
};

/** A medical facility (hospital, clinic, etc.) registered in the Find a Doc database. */
export type Facility = {
  __typename?: 'Facility';
  /** Short note for visitors in English (#294). Set together with additionalInfoJa, or neither. */
  additionalInfoEn?: Maybe<Scalars['String']['output']>;
  /** Short note for visitors in Japanese (#294). Set together with additionalInfoEn, or neither. */
  additionalInfoJa?: Maybe<Scalars['String']['output']>;
  /**
   * When a moderator archived this facility. Null while it is active.
   * Archived facilities are hidden from the public, and only moderators can read them.
   */
  archivedAt?: Maybe<Scalars['String']['output']>;
  /** Why a moderator archived this facility. Null when active, and for anyone who cannot edit facilities. */
  archivedReason?: Maybe<Scalars['String']['output']>;
  /**
   * True once the clinic owner has saved booking settings for this facility.
   * The clinic page shows Book, and patients may book, only then.
   */
  bookingEnabled: Scalars['Boolean']['output'];
  /** Services this facility offers, from the controlled list. An empty list is unknown, and readers see nothing. */
  careServices: Array<CareService>;
  /** The city record for cityId. Null when the facility has no city. */
  city?: Maybe<City>;
  /** City this facility is published under. Null until a city we own is chosen. */
  cityId?: Maybe<Scalars['ID']['output']>;
  /** Contact information for the facility. */
  contact: Contact;
  /** ISO 8601 timestamp of when this facility was created. */
  createdDate: Scalars['String']['output'];
  /** Google place id for this facility. Display fields are not stored from Places. */
  googlePlaceId?: Maybe<Scalars['String']['output']>;
  /** IDs of healthcare professionals associated with this facility. */
  healthcareProfessionalIds: Array<Scalars['ID']['output']>;
  /**
   * When a moderator hid this facility. Null while it is listed.
   * A hidden facility is left out of public directory reads but still takes bookings, and only moderators can read it.
   */
  hiddenAt?: Maybe<Scalars['String']['output']>;
  /** Why a moderator hid this facility. Null when listed, and for anyone who cannot edit facilities. */
  hiddenReason?: Maybe<Scalars['String']['output']>;
  /** Unique identifier for the facility. */
  id: Scalars['ID']['output'];
  /** Whether this clinic takes Japanese public health insurance. Null is unknown. */
  japaneseInsurance?: Maybe<JapaneseInsurance>;
  /**
   * Internal moderator note on where japaneseInsurance came from: a link, or a call.
   * Null for anyone who cannot edit facilities, and when there is no note.
   */
  japaneseInsuranceSource?: Maybe<Scalars['String']['output']>;
  /**
   * Latitude for map placement.
   * Null on an online facility (no street address / no pin).
   */
  mapLatitude?: Maybe<Scalars['Float']['output']>;
  /**
   * Longitude for map placement.
   * Null on an online facility (no street address / no pin).
   */
  mapLongitude?: Maybe<Scalars['Float']['output']>;
  /** Name of the facility in English. */
  nameEn: Scalars['String']['output'];
  /** Name of the facility in Japanese. */
  nameJa: Scalars['String']['output'];
  /**
   * True only when a moderator selected online (no street address).
   * Default is false. Address, city, and map are not required when true.
   */
  online: Scalars['Boolean']['output'];
  /**
   * Published opening hours in Japan time (#294). An empty list is unknown, and readers see nothing.
   * Once any block is known, a day with no block is closed, public holidays included.
   */
  openingHours: Array<OpeningHours>;
  /**
   * Payment methods this facility accepts (#20). An empty list is unknown, not cash only.
   * Brands come from a controlled list for each type.
   */
  paymentOptions?: Maybe<Array<PaymentOption>>;
  /** Where the facility record came from. Null on rows that have not been classified. */
  source?: Maybe<FacilitySource>;
  /**
   * Languages this facility advertises without a named professional.
   * Only values from the published language list. Storing these does not create a healthcare professional.
   */
  supportedLanguages: Array<Locale>;
  /** ISO 8601 timestamp of the last update to this facility. */
  updatedDate: Scalars['String']['output'];
  /** Whether the location is confirmed. Unresolved rows are UNVERIFIED_LOCATION. */
  verificationStatus: FacilityVerificationStatus;
};

/** A visitor's report against one published facility. */
export type FacilityCorrection = {
  __typename?: 'FacilityCorrection';
  /** Only the fields the visitor changed. Approval writes only these. */
  changes: FacilityCorrectionChanges;
  /** The other Find a Doc listing, for a DUPLICATE report. */
  duplicateListingUrl?: Maybe<Scalars['String']['output']>;
  /** The facility the report is about. */
  facilityId: Scalars['ID']['output'];
  /** What the visitor says is wrong. */
  reasons: Array<FacilityCorrectionReason>;
  /** How the visitor knows, when they said. */
  reporterRelation?: Maybe<CorrectionReporterRelation>;
};

/** The fields a visitor changed. A field the visitor did not change is null. */
export type FacilityCorrectionChanges = {
  __typename?: 'FacilityCorrectionChanges';
  /** Corrected address. Sent with WRONG_CITY. */
  address?: Maybe<PhysicalAddress>;
  /** City a moderator chose from the vocabulary. A WRONG_CITY correction is not approved without it. */
  cityId?: Maybe<Scalars['ID']['output']>;
  /** Corrected payment options. Sent with WRONG_PAYMENT. */
  paymentOptions?: Maybe<Array<PaymentOption>>;
  /** Corrected phone number. Sent with WRONG_CONTACT. */
  phone?: Maybe<Scalars['String']['output']>;
  /** Corrected facility languages. Sent with WRONG_LANGUAGES. Does not change any professional. */
  supportedLanguages?: Maybe<Array<Locale>>;
  /** Corrected website. Sent with WRONG_CONTACT. */
  website?: Maybe<Scalars['String']['output']>;
};

/**
 * A visitor's report from a clinic page. No name, email, or phone of the visitor.
 * Each changed field belongs to one reason and is refused without it.
 */
export type FacilityCorrectionInput = {
  /** Corrected address. Needs WRONG_CITY. */
  address?: InputMaybe<PhysicalAddressInput>;
  /** The other Find a Doc listing, https only. Needs DUPLICATE. */
  duplicateListingUrl?: InputMaybe<Scalars['String']['input']>;
  /** A published facility. */
  facilityId: Scalars['ID']['input'];
  /** Anything else, up to 1000 characters. */
  notes?: InputMaybe<Scalars['String']['input']>;
  /** Corrected payment options. Needs WRONG_PAYMENT. */
  paymentOptions?: InputMaybe<Array<PaymentOptionsInput>>;
  /** Corrected phone number. Needs WRONG_CONTACT. */
  phone?: InputMaybe<Scalars['String']['input']>;
  /** At least one reason. */
  reasons: Array<FacilityCorrectionReason>;
  /** How the visitor knows. */
  reporterRelation?: InputMaybe<CorrectionReporterRelation>;
  /** Corrected facility languages from the published list. Needs WRONG_LANGUAGES. */
  supportedLanguages?: InputMaybe<Array<Locale>>;
  /** Corrected website, https only. Needs WRONG_CONTACT. */
  website?: InputMaybe<Scalars['String']['input']>;
};

/** What a visitor says is wrong with a clinic listing. */
export enum FacilityCorrectionReason {
  /** The clinic has closed or moved. Approval does not unpublish it. */
  Closed = 'CLOSED',
  /** The clinic is listed twice. Approval never merges listings. */
  Duplicate = 'DUPLICATE',
  /** Something else, described in the notes. */
  Other = 'OTHER',
  /** The address or the city is wrong. A moderator picks the city before approval. */
  WrongCity = 'WRONG_CITY',
  /** The phone number or website is wrong. */
  WrongContact = 'WRONG_CONTACT',
  /** The languages the facility supports are wrong. */
  WrongLanguages = 'WRONG_LANGUAGES',
  /** The payment or insurance options are wrong. */
  WrongPayment = 'WRONG_PAYMENT'
}

/** The answer to a correction. It carries no id, so a visitor cannot read the submission back. */
export type FacilityCorrectionResult = {
  __typename?: 'FacilityCorrectionResult';
  isSuccessful: Scalars['Boolean']['output'];
};

/** A live Google place a moderator can confirm. Do not store the name or address from this type. */
export type FacilityPlaceCandidate = {
  __typename?: 'FacilityPlaceCandidate';
  address?: Maybe<Scalars['String']['output']>;
  category?: Maybe<Scalars['String']['output']>;
  confidence: PlaceMatchConfidence;
  name?: Maybe<Scalars['String']['output']>;
  placeId: Scalars['String']['output'];
};

/** Search filters for querying facilities. All filters are combined with AND logic. */
export type FacilitySearchFilters = {
  /** Active (the default), archived, or both. ARCHIVED and ALL are for moderators. */
  archive?: InputMaybe<ArchiveFilter>;
  /** Filter by contact information. */
  contact?: InputMaybe<ContactInput>;
  /** Filter by creation date (ISO 8601). */
  createdDate?: InputMaybe<Scalars['String']['input']>;
  /** Filter by associated healthcare professional IDs. */
  healthcareProfessionalIds?: InputMaybe<Array<Scalars['String']['input']>>;
  /** Filter by associated healthcare professional name. */
  healthcareProfessionalName?: InputMaybe<Scalars['String']['input']>;
  /** Maximum number of results to return. */
  limit?: InputMaybe<Scalars['Int']['input']>;
  /** Filter by facility name in English (partial match). */
  nameEn?: InputMaybe<Scalars['String']['input']>;
  /** Filter by facility name in Japanese (partial match). */
  nameJa?: InputMaybe<Scalars['String']['input']>;
  /** Number of results to skip for pagination. */
  offset?: InputMaybe<Scalars['Int']['input']>;
  /** Ordering rules for the results. */
  orderBy?: InputMaybe<Array<OrderBy>>;
  /**
   * Filter by prefecture. Accepts an English prefecture key (e.g. "Okinawa", case-insensitive)
   * or the Japanese name (e.g. "沖縄県"). Unknown prefectures are rejected.
   */
  prefecture?: InputMaybe<Scalars['String']['input']>;
  /**
   * One text query matched against the English name, Japanese name, or id.
   * Applied before pagination. Blank leaves the list unfiltered.
   */
  query?: InputMaybe<Scalars['String']['input']>;
  /**
   * Only return facilities with at least one healthcare professional who practices all of these specialties.
   * Combined with spokenLanguages, the same professional must match both.
   */
  specialties?: InputMaybe<Array<Specialty>>;
  /**
   * Only return facilities that advertise every one of these languages.
   * A facility matches when supportedLanguages includes them all, or when one professional speaks them all.
   * Combined with specialties, the same professional must match both. Facility-level languages do not.
   */
  spokenLanguages?: InputMaybe<Array<Locale>>;
  /** Filter by last updated date (ISO 8601). */
  updatedDate?: InputMaybe<Scalars['String']['input']>;
};

/** Where a facility record came from. */
export enum FacilitySource {
  Manual = 'MANUAL',
  MhlwMultilingualInstitutions = 'MHLW_MULTILINGUAL_INSTITUTIONS'
}

/** Facility data embedded within a submission. */
export type FacilitySubmission = {
  __typename?: 'FacilitySubmission';
  /** City a moderator chose for this facility, from the city vocabulary. Null until one is chosen. */
  cityId?: Maybe<Scalars['ID']['output']>;
  /** Submitted contact information. */
  contact?: Maybe<Contact>;
  /**
   * Existing healthcare professionals the moderator chose for this listing. Approval links them to
   * the facility and creates no new professional.
   */
  healthcareProfessionalIds: Array<Scalars['ID']['output']>;
  /** ID of an existing facility, if this submission updates one. */
  id?: Maybe<Scalars['ID']['output']>;
  /** Submitted latitude coordinate. */
  mapLatitude?: Maybe<Scalars['Float']['output']>;
  /** Submitted longitude coordinate. */
  mapLongitude?: Maybe<Scalars['Float']['output']>;
  /** Submitted facility name in English. */
  nameEn?: Maybe<Scalars['String']['output']>;
  /** Submitted facility name in Japanese. */
  nameJa?: Maybe<Scalars['String']['output']>;
  /**
   * True when this facility is online (no street address): a moderator marked it, or the visitor
   * named an online-only clinic. Absent or false means a normal facility.
   */
  online?: Maybe<Scalars['Boolean']['output']>;
};

/** Location check for a facility. UNVERIFIED_LOCATION means there is no cityId. */
export enum FacilityVerificationStatus {
  Confirmed = 'CONFIRMED',
  Unverified = 'UNVERIFIED',
  UnverifiedLocation = 'UNVERIFIED_LOCATION'
}

/** A healthcare professional's gender (#224). A moderator sets it from a source, never from a name or a photo. */
export enum Gender {
  Female = 'FEMALE',
  Male = 'MALE',
  /** Nobody has checked yet. */
  Unknown = 'UNKNOWN',
  /** The professional or clinic chose not to say. */
  Unspecified = 'UNSPECIFIED'
}

/** A healthcare professional registered in the Find a Doc database. */
export type HealthcareProfessional = {
  __typename?: 'HealthcareProfessional';
  /** Credentials other than the clinical license, such as PhD or MPH. */
  additionalCredentials: Array<Degree>;
  /** Free-text notes or instructions for patients. */
  additionalInfoForPatients?: Maybe<Scalars['String']['output']>;
  /**
   * When a moderator archived this professional. Null while active.
   * Archived professionals are hidden from the public, and only moderators can read them.
   */
  archivedAt?: Maybe<Scalars['String']['output']>;
  /** Why a moderator archived this professional. Null when active, and for anyone who cannot edit professionals. */
  archivedReason?: Maybe<Scalars['String']['output']>;
  /** ISO 8601 timestamp of when this record was created. */
  createdDate: Scalars['String']['output'];
  /** Academic or professional degrees held. */
  degrees: Array<Degree>;
  /** IDs of facilities where this professional practices. */
  facilityIds: Array<Scalars['ID']['output']>;
  /**
   * The professional's gender (#224). UNKNOWN until a moderator sets it from a source.
   * Doctor pages show MALE and FEMALE only; UNSPECIFIED and UNKNOWN show nothing.
   */
  gender: Gender;
  /** Unique identifier for the healthcare professional. */
  id: Scalars['ID']['output'];
  /** Suggestion for a dual license. A moderator decides whether to apply it. */
  licenseRecommendation?: Maybe<Scalars['String']['output']>;
  /** NEEDS_REVIEW is the moderator queue. CONFIRMED keeps a dual license. */
  licenseReview?: Maybe<LicenseReviewStatus>;
  /** NEEDS_REVIEW means the backfill guessed or could not fill one of the two names (#282). */
  nameReview?: Maybe<NameReviewStatus>;
  /** Localized names of the healthcare professional (e.g. English and Japanese). */
  names: Array<LocalizedName>;
  /** One clinical license. Empty while a dual license is unresolved or confirmed as dual. */
  primaryLicense?: Maybe<Degree>;
  /** Medical specialties practiced. */
  specialties: Array<Specialty>;
  /** Languages the healthcare professional speaks. */
  spokenLanguages: Array<Locale>;
  /** ISO 8601 timestamp of the last update to this record. */
  updatedDate: Scalars['String']['output'];
};

/** Search filters for querying healthcare professionals. All filters are combined with AND logic. */
export type HealthcareProfessionalSearchFilters = {
  /** Active (the default), archived, or both. ARCHIVED and ALL are for moderators. */
  archive?: InputMaybe<ArchiveFilter>;
  /** Filter by creation date (ISO 8601). */
  createdDate?: InputMaybe<Scalars['String']['input']>;
  /** Filter by degrees. */
  degrees?: InputMaybe<Array<Degree>>;
  /** Filter to professionals linked to at least one of these facility IDs. */
  facilityIds?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Filter by specific healthcare professional IDs. */
  ids?: InputMaybe<Array<Scalars['ID']['input']>>;
  /** Only professionals in this license queue. NEEDS_REVIEW is the dual-license queue. */
  licenseReview?: InputMaybe<LicenseReviewStatus>;
  /** Maximum number of results to return. */
  limit?: InputMaybe<Scalars['Int']['input']>;
  /** Only professionals in this name queue. NEEDS_REVIEW lists names a moderator must check (#282). */
  nameReview?: InputMaybe<NameReviewStatus>;
  /** Filter by localized names. */
  names?: InputMaybe<Array<LocalizedNameInput>>;
  /** Number of results to skip for pagination. */
  offset?: InputMaybe<Scalars['Int']['input']>;
  /** Ordering rules for the results. */
  orderBy?: InputMaybe<Array<OrderBy>>;
  /**
   * One text query matched against any localized given name, middle name, family name, or id.
   * Applied before pagination. Blank leaves the list unfiltered.
   */
  query?: InputMaybe<Scalars['String']['input']>;
  /** Filter by specialties. */
  specialties?: InputMaybe<Array<Specialty>>;
  /** Filter by spoken languages. */
  spokenLanguages?: InputMaybe<Array<Locale>>;
  /** Filter by last updated date (ISO 8601). */
  updatedDate?: InputMaybe<Scalars['String']['input']>;
};

/** Healthcare professional data embedded within a submission. */
export type HealthcareProfessionalSubmission = {
  __typename?: 'HealthcareProfessionalSubmission';
  /** Submitted free-text notes for patients. */
  additionalInfoForPatients?: Maybe<Scalars['String']['output']>;
  /** Submitted degrees. */
  degrees?: Maybe<Array<Degree>>;
  /** IDs of facilities where this professional practices. */
  facilityIds: Array<Scalars['ID']['output']>;
  /** Gender a moderator set on the draft (#224). Absent means UNKNOWN. */
  gender?: Maybe<Gender>;
  /** ID of an existing healthcare professional, if this submission updates one. */
  id?: Maybe<Scalars['ID']['output']>;
  /** Submitted localized names. */
  names: Array<LocalizedName>;
  /** Submitted specialties. */
  specialties?: Maybe<Array<Specialty>>;
  /** Submitted spoken languages. */
  spokenLanguages: Array<Locale>;
};

/** How often a weekly-hours block repeats (#203). Dates are Japan days, YYYY-MM-DD. */
export enum HoursRecurrence {
  /** Every intervalWeeks weeks, starting on anchorDate. */
  Interval = 'INTERVAL',
  /** One weekday of each month: weekOfMonth is 1 to 4, or -1 for the last. */
  MonthlyNth = 'MONTHLY_NTH',
  /** Every week. */
  Weekly = 'WEEKLY'
}

export type HoursRepeat = {
  __typename?: 'HoursRepeat';
  /** INTERVAL only: the first day, on the block's weekday. */
  anchorDate?: Maybe<Scalars['String']['output']>;
  /** Last day the block applies, or null. */
  endsOn?: Maybe<Scalars['String']['output']>;
  /** INTERVAL only: 2 to 12. */
  intervalWeeks?: Maybe<Scalars['Int']['output']>;
  recurrence: HoursRecurrence;
  /** First day the block applies, or null. */
  startsOn?: Maybe<Scalars['String']['output']>;
  /** MONTHLY_NTH only: 1 to 4, or -1 for the last. */
  weekOfMonth?: Maybe<Scalars['Int']['output']>;
};

export type HoursRepeatInput = {
  /** INTERVAL only: the first day, YYYY-MM-DD, on the block's weekday. Ignored for other rules. */
  anchorDate?: InputMaybe<Scalars['String']['input']>;
  /** Last day the block applies, YYYY-MM-DD, or null. Not before startsOn. */
  endsOn?: InputMaybe<Scalars['String']['input']>;
  /** INTERVAL only: 2 to 12. Ignored for other rules. */
  intervalWeeks?: InputMaybe<Scalars['Int']['input']>;
  recurrence: HoursRecurrence;
  /** First day the block applies, YYYY-MM-DD, or null. */
  startsOn?: InputMaybe<Scalars['String']['input']>;
  /** MONTHLY_NTH only: 1 to 4, or -1 for the last. Ignored for other rules. */
  weekOfMonth?: InputMaybe<Scalars['Int']['input']>;
};

export type InviteClinicMemberInput = {
  email: Scalars['String']['input'];
  facilityId: Scalars['ID']['input'];
  role: ClinicMemberRole;
};

export type InviteProfessionalInput = {
  email: Scalars['String']['input'];
  facilityId: Scalars['ID']['input'];
  professionalId: Scalars['ID']['input'];
};

/**
 * Whether a clinic is designated to bill Japanese public health insurance (保険医療機関).
 * A null value on a facility is unknown.
 */
export enum JapaneseInsurance {
  /** The clinic takes Japanese public health insurance. */
  Accepted = 'ACCEPTED',
  /** The clinic does not take Japanese public health insurance. The visit is self-pay (自由診療). */
  NotAccepted = 'NOT_ACCEPTED'
}

/** A spoken-language code with its labels. A label names the language, not the region. */
export type LanguageDefinition = {
  __typename?: 'LanguageDefinition';
  code: Locale;
  nameEn: Scalars['String']['output'];
  nameJa: Scalars['String']['output'];
  /** The language's own name, for example 日本語 or Español. */
  nameNative: Scalars['String']['output'];
  /** True when the code is a search facet. Only these are useful as search filters. */
  published: Scalars['Boolean']['output'];
};

/** Moderator queue for a professional license. CONFIRMED keeps a dual license. */
export enum LicenseReviewStatus {
  /** A moderator confirmed that more than one clinical license should stay. */
  Confirmed = 'CONFIRMED',
  /** A moderator still needs to choose the primary license. */
  NeedsReview = 'NEEDS_REVIEW'
}

/** An owner's or doctor's change that waits for a moderator. */
export type ListingChangeRequest = {
  __typename?: 'ListingChangeRequest';
  /** The requested values as JSON: nameEn, nameJa, address, googleMapsUrl, note, or names. */
  changes: Scalars['String']['output'];
  createdDate: Scalars['String']['output'];
  decidedAt?: Maybe<Scalars['String']['output']>;
  decisionNote?: Maybe<Scalars['String']['output']>;
  /** Set for a clinic change. */
  facilityId?: Maybe<Scalars['ID']['output']>;
  id: Scalars['ID']['output'];
  /** Set for a doctor change. */
  professionalId?: Maybe<Scalars['ID']['output']>;
  status: ListingChangeRequestStatus;
};

export enum ListingChangeRequestStatus {
  Approved = 'APPROVED',
  Pending = 'PENDING',
  Rejected = 'REJECTED',
  Withdrawn = 'WITHDRAWN'
}

/** One person's request to manage one clinic's listing, as the claimant sees it. */
export type ListingClaim = {
  __typename?: 'ListingClaim';
  /** True once the claimant confirmed they may act for the clinic. */
  attested: Scalars['Boolean']['output'];
  claimantName?: Maybe<Scalars['String']['output']>;
  claimantTitle?: Maybe<Scalars['String']['output']>;
  /** Code tries left. At 0 the step is locked until a moderator calls again. */
  contactCodeAttemptsLeft: Scalars['Int']['output'];
  /** True once the email matched or the claimant typed the code a moderator read out on the phone. */
  contactVerified: Scalars['Boolean']['output'];
  createdDate: Scalars['String']['output'];
  decidedAt?: Maybe<Scalars['String']['output']>;
  /** The moderator's reason, shown to the claimant on a rejected claim. */
  decisionNote?: Maybe<Scalars['String']['output']>;
  documentKind?: Maybe<ListingClaimDocumentKind>;
  /** True when the verified sign-in email is on the clinic website's domain. No call is needed then. */
  emailDomainMatched: Scalars['Boolean']['output'];
  facilityId: Scalars['ID']['output'];
  facilityNameEn: Scalars['String']['output'];
  facilityNameJa: Scalars['String']['output'];
  /** The phone number on the listing. A moderator calls it to check the claimant works there. */
  facilityPhone?: Maybe<Scalars['String']['output']>;
  hasDocument: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  status: ListingClaimStatus;
  submittedAt?: Maybe<Scalars['String']['output']>;
};

/** The document that shows the claimant's clinic is a real medical institution. */
export enum ListingClaimDocumentKind {
  /** 保険医療機関指定通知書 */
  InsuranceDesignation = 'INSURANCE_DESIGNATION',
  /** A copy of the 診療所開設届 (or 開設許可). */
  OpeningNotice = 'OPENING_NOTICE',
  /** 履歴事項全部証明書 for the clinic's medical corporation. */
  RegistryCertificate = 'REGISTRY_CERTIFICATE'
}

export type ListingClaimDocumentUploadUrl = {
  __typename?: 'ListingClaimDocumentUploadUrl';
  expiresAt: Scalars['String']['output'];
  headers: Array<BookingUploadHeader>;
  /** Pass this to setListingClaimDocument once the PUT has finished. */
  objectKey: Scalars['String']['output'];
  uploadUrl: Scalars['String']['output'];
};

/** A listing claim as a moderator reviews it. */
export type ListingClaimReview = {
  __typename?: 'ListingClaimReview';
  /** True while a code from startListingClaimCall waits to be typed in. */
  callCodeActive: Scalars['Boolean']['output'];
  claim: ListingClaim;
  /** The claimant's verified sign-in email. */
  email: Scalars['String']['output'];
  facilityWebsite?: Maybe<Scalars['String']['output']>;
};

/** Where a listing claim is (apps/server/docs/listing-claims.md). */
export enum ListingClaimStatus {
  Approved = 'APPROVED',
  /** Started. It still needs the claimant's details, a contact check, or a document. */
  Draft = 'DRAFT',
  /** Sent, waiting for a moderator. */
  Pending = 'PENDING',
  Rejected = 'REJECTED',
  Withdrawn = 'WITHDRAWN'
}

/** Language and region locale codes (BCP 47 style). Used to represent spoken languages. */
export enum Locale {
  /** Akan (Ghana) */
  AkGh = 'ak_GH',
  /** Amharic (Ethiopia) */
  AmEt = 'am_ET',
  /** Arabic (United Arab Emirates) */
  ArAe = 'ar_AE',
  /** Bambara (Mali) */
  BmMl = 'bm_ML',
  /** Bengali (Bangladesh) */
  BnBd = 'bn_BD',
  /** Bosnian (Bosnia and Herzegovina) */
  BsBa = 'bs_BA',
  /** Catalan (Spain) */
  CaEs = 'ca_ES',
  /** Cherokee (United States) */
  ChrUs = 'chr_US',
  /** Czech (Czech Republic) */
  CsCz = 'cs_CZ',
  /** Welsh (United Kingdom) */
  CyGb = 'cy_GB',
  /** Danish (Denmark) */
  DaDk = 'da_DK',
  /** German (Germany) */
  DeDe = 'de_DE',
  /** Ewe (Ghana) */
  EeGh = 'ee_GH',
  /** Greek (Greece) */
  ElGr = 'el_GR',
  /** English (United States) */
  EnUs = 'en_US',
  /** Spanish (Spain) */
  EsEs = 'es_ES',
  /** Estonian (Estonia) */
  EtEe = 'et_EE',
  /** Persian (Afghanistan) */
  FaAf = 'fa_AF',
  /** Finnish (Finland) */
  FiFi = 'fi_FI',
  /** French (France) */
  FrFr = 'fr_FR',
  /** Gusii (Kenya) */
  GuzKe = 'guz_KE',
  /** Hebrew (Israel) */
  HeIl = 'he_IL',
  /** Hindi (India) */
  HiIn = 'hi_IN',
  /** Croatian (Croatia) */
  HrHr = 'hr_HR',
  /** Hungarian (Hungary) */
  HuHu = 'hu_HU',
  /** Armenian (Armenia) */
  HyAm = 'hy_AM',
  /** Indonesian (Indonesia) */
  IdId = 'id_ID',
  /** Igbo (Nigeria) */
  IgNg = 'ig_NG',
  /** Icelandic (Iceland) */
  IsIs = 'is_IS',
  /** Italian (Italy) */
  ItIt = 'it_IT',
  /** Japanese (Japan) */
  JaJp = 'ja_JP',
  /** Kabyle (Algeria) */
  KabDz = 'kab_DZ',
  /** Khmer (Cambodia) */
  KmKh = 'km_KH',
  /** Kannada (India) */
  KnIn = 'kn_IN',
  /** Korean (South Korea) */
  KoKr = 'ko_KR',
  /** Langi (Tanzania) */
  LagTz = 'lag_TZ',
  /** Ganda (Uganda) */
  LgUg = 'lg_UG',
  /** Latvian (Latvia) */
  LvLv = 'lv_LV',
  /** Mongolian (Mongolia) */
  MnMn = 'mn_MN',
  /** Norwegian Bokmal (Norway) */
  NbNo = 'nb_NO',
  /** Nepali (Nepal) */
  NeNp = 'ne_NP',
  /** Dutch (Belgium) */
  NlBe = 'nl_BE',
  /** Polish (Poland) */
  PlPl = 'pl_PL',
  /** Portuguese (Brazil) */
  PtBr = 'pt_BR',
  /** Russian (Russia) */
  RuRu = 'ru_RU',
  /** Sinhala (Sri Lanka) */
  SiLk = 'si_LK',
  /** Albanian (Albania) */
  SqAl = 'sq_AL',
  /** Serbian (Cyrillic) */
  SrCyrl = 'sr_Cyrl',
  /** Swahili (Kenya) */
  SwKe = 'sw_KE',
  /** Thai (Thailand) */
  ThTh = 'th_TH',
  /** Tagalog (Philippines) */
  TlPh = 'tl_PH',
  /** Turkish (Turkey) */
  TrTr = 'tr_TR',
  /** Unspecified Language (Undefined) */
  Und = 'und',
  /** Vietnamese (Vietnam) */
  ViVn = 'vi_VN',
  /** Chinese (Simplified, China) */
  ZhCn = 'zh_CN',
  /** Chinese (Traditional, Hong Kong SAR China) */
  ZhHk = 'zh_HK',
  /** Chinese (Traditional, Taiwan) */
  ZhTw = 'zh_TW'
}

/** A person's name localized to a specific language/locale. */
export type LocalizedName = {
  __typename?: 'LocalizedName';
  /** First (given) name. */
  firstName: Scalars['String']['output'];
  /** Last (family) name. */
  lastName: Scalars['String']['output'];
  /** The locale this name is written in. */
  locale: Locale;
  /** Middle name, if applicable. */
  middleName?: Maybe<Scalars['String']['output']>;
};

/** Input for providing a localized name. */
export type LocalizedNameInput = {
  /** First (given) name. */
  firstName: Scalars['String']['input'];
  /** Last (family) name. */
  lastName: Scalars['String']['input'];
  /** The locale this name is written in. */
  locale: Locale;
  /** Middle name, if applicable. */
  middleName?: InputMaybe<Scalars['String']['input']>;
};

/** A listing the signed-in user may manage in the clinics app. */
export type ManagedListing = {
  __typename?: 'ManagedListing';
  facilityId: Scalars['ID']['output'];
  /** True when the clinic also takes bookings, so the booking tabs show. */
  hasBookingPlan: Scalars['Boolean']['output'];
  nameEn: Scalars['String']['output'];
  nameJa: Scalars['String']['output'];
  /** The owner's name, address, or pin change waiting for a moderator. */
  pendingChange?: Maybe<ListingChangeRequest>;
  /** Doctors linked to this clinic, with their sign-in status. Owners only; empty for staff. */
  professionals: Array<ManagedProfessional>;
  role: ClinicMemberRole;
};

/** A doctor linked to a managed clinic. */
export type ManagedProfessional = {
  __typename?: 'ManagedProfessional';
  /** True once the doctor signed in with that email. */
  claimed: Scalars['Boolean']['output'];
  /** True when another clinic already invited this doctor. Only that invite counts. */
  invitedByAnotherClinic: Scalars['Boolean']['output'];
  /** The email the clinic invited, or null when there is no invite. */
  invitedEmail?: Maybe<Scalars['String']['output']>;
  licenseStatus: ProfessionalLicenseStatus;
  names: Array<LocalizedName>;
  professionalId: Scalars['ID']['output'];
};

/**
 * Live place details for an open form. Do not store this response.
 * A moderator may copy these values into empty facility fields.
 */
export type MapsPlacePreview = {
  __typename?: 'MapsPlacePreview';
  address?: Maybe<Scalars['String']['output']>;
  /** Short place type, such as Medical clinic. */
  category?: Maybe<Scalars['String']['output']>;
  city?: Maybe<Scalars['String']['output']>;
  latitude?: Maybe<Scalars['Float']['output']>;
  longitude?: Maybe<Scalars['Float']['output']>;
  name?: Maybe<Scalars['String']['output']>;
  placeId?: Maybe<Scalars['String']['output']>;
  postalCode?: Maybe<Scalars['String']['output']>;
  prefecture?: Maybe<Scalars['String']['output']>;
  /** Street line only. The postal code, prefecture, and city stay in their own fields. */
  street?: Maybe<Scalars['String']['output']>;
};

export type Mutation = {
  __typename?: 'Mutation';
  /**
   * Archive a facility: hide it from the public and booking, and keep the record, its professional
   * links, and its import rows. The reason is required, at most 500 characters, and only moderators
   * can read it. A facility with an upcoming requested or confirmed appointment is refused.
   */
  archiveFacility: Facility;
  /**
   * Archive a healthcare professional: hide them from the public and keep the record and its facility links.
   * The reason is required, at most 500 characters, and only moderators can read it.
   */
  archiveHealthcareProfessional: HealthcareProfessional;
  /**
   * Short-lived GET URL for a booking upload. Identity files are never inlined in GraphQL.
   * INLINE (the default) opens the file in the browser; ATTACHMENT saves a copy.
   */
  bookingUploadDownloadUrl: BookingUploadDownloadUrl;
  /** The patient cancels with the private token from the email link. Frees the slot. */
  cancelBookingByToken: PatientBookingView;
  /**
   * Store a Google place id a moderator confirmed.
   * The facility name and address are not changed.
   */
  confirmFacilityPlaceId: Facility;
  /** The 6-digit code a moderator read out on the clinic's phone. Five wrong tries lock the step. */
  confirmListingClaimContactCode: ListingClaim;
  /**
   * Create a short-lived upload URL for one booking file field.
   * The browser uploads the file, then passes uploadId to submitBooking.
   */
  createBookingUploadUrl: BookingUploadUrl;
  /** Close a range on the clinic calendar. Appointments already in it are unchanged. */
  createClinicAvailabilityClosure: ClinicAvailabilityClosure;
  /** Paint a 30-minute-aligned availability window on the clinic calendar. */
  createClinicAvailabilityWindow: ClinicAvailabilityWindow;
  /** Create a new facility record. */
  createFacility: Facility;
  /** Create a new healthcare professional record. */
  createHealthcareProfessional: HealthcareProfessional;
  /** A short-lived upload URL for the claim's document. */
  createListingClaimDocumentUploadUrl: ListingClaimDocumentUploadUrl;
  /**
   * A short-lived upload URL for the clinic's PayPay QR. The clinic owner only. PNG, JPEG, or WebP up to
   * 1 MB; the server checks the stored file again on save.
   */
  createPaymentQrUploadUrl: PaymentQrUploadUrl;
  /** Create a new community submission for a healthcare professional or facility. */
  createSubmission: Submission;
  /** Create a new user account. */
  createUser: User;
  /** Approve or reject an owner or doctor change. Moderators only. */
  decideListingChangeRequest: ListingChangeRequest;
  /** Approve or reject a pending claim. Approval makes the claimant the clinic's owner. */
  decideListingClaim: ListingClaimReview;
  /** Mark a doctor's license verified or rejected. Moderators only. */
  decideProfessionalLicense: ProfessionalLicenseCheck;
  /** Reopen a closed range. */
  deleteClinicAvailabilityClosure: DeleteResult;
  /** Remove one availability window. Existing appointments are unchanged. */
  deleteClinicAvailabilityWindow: DeleteResult;
  /** Remove an interpreter. Refused while an upcoming visit holds them (INTERPRETER_HAS_BOOKINGS). */
  deleteClinicInterpreter: DeleteResult;
  /**
   * Permanently delete a healthcare professional, for a request to erase their data. Admins only; it
   * cannot be undone. It removes the professional, their facility links, the submissions that name them,
   * and their details in earlier audit log values. Refused with PROFESSIONAL_HAS_UPCOMING_BOOKINGS while
   * they have an upcoming appointment.
   */
  deleteHealthcareProfessional: DeleteResult;
  /** Delete a submission by ID. */
  deleteSubmission: DeleteResult;
  /**
   * Hide a facility from the public directory: search, its clinic page, hubs, the sitemap, and
   * doctor pages. It still takes bookings, so a clinic can test booking before it is listed.
   * The reason is required, at most 500 characters, and only moderators can read it.
   */
  hideFacility: Facility;
  /** Invite an email to one clinic. Admins invite anyone; an owner invites staff. */
  inviteClinicMember: ClinicMember;
  /** Invite a doctor linked to your verified clinic to manage their own profile. Owners only. */
  inviteProfessional: ManagedProfessional;
  /** Store a city place id. Does not store a Places name, address, or coordinate. */
  recordCityPlaceId: City;
  /** Remove a clinic member. Admins remove anyone; an owner removes staff. */
  removeClinicMember: DeleteResult;
  /**
   * Texts a six-digit code that confirms the patient's mobile for an SMS booking. Signed-out,
   * for visitors in Japan, and rate-limited per address, per number, and across every clinic.
   */
  requestBookingSmsCode: BookingSmsCode;
  /** Send a name, address, or pin change to the moderators. One open request per clinic. */
  requestListingChange: ListingChangeRequest;
  /** Send a name change to the moderators. */
  requestMyProfileChange: ListingChangeRequest;
  /** Add or change one interpreter, with their whole week (#205). The clinic owner only. */
  saveClinicInterpreter: ClinicInterpreter;
  /** Turn clinic interpretation on or off (#205). Admins only; it is meant to be a paid add-on. */
  setBookingInterpretation: BookingSettings;
  /** Let a clinic take bookings, or stop. Admins only. It is meant to be a paid plan. */
  setBookingPlan: Scalars['Boolean']['output'];
  /** Let patients ask for SMS as well as email, or stop (#206). Admins only; it is meant to be a paid add-on. */
  setBookingSms: BookingSettings;
  /** Replace the clinic's usual week. Members and moderators. */
  setClinicWeeklyHours: Array<ClinicWeeklyHours>;
  /** Attach an uploaded document to a draft claim. It replaces the earlier one. */
  setListingClaimDocument: ListingClaim;
  /** Start, or return the open, claim on a published clinic for the signed-in user. */
  startListingClaim: ListingClaim;
  /**
   * A new 6-digit code for a moderator to read out when they call the clinic's listed phone. It
   * replaces the last one and resets the tries. Moderators only. The API keeps only its hash.
   */
  startListingClaimCall: Scalars['String']['output'];
  /**
   * Submit a clinic booking form.
   * Sends a SES notification when email is configured; otherwise records the row only.
   */
  submitBooking: BookingSubmissionResult;
  /**
   * Report an error on a published clinic. Signed-out visitors may call it, within a small
   * per-address budget. The report waits for a moderator as a CORRECTION submission.
   */
  submitFacilityCorrection: FacilityCorrectionResult;
  /** Send a complete draft claim to the moderators. */
  submitListingClaim: ListingClaim;
  /** Send your 医籍登録番号 and registration year for a moderator to check. */
  submitMyLicense: MyProfessionalProfile;
  /** Bring an archived facility back. Clears the archive reason. */
  unarchiveFacility: Facility;
  /** Bring an archived healthcare professional back. Clears the archive reason. */
  unarchiveHealthcareProfessional: HealthcareProfessional;
  /** List a hidden facility again. Clears the hidden reason. */
  unhideFacility: Facility;
  /** Staff confirm, decline, cancel, complete, or mark a confirmed visit unpaid. Declined and cancelled free the slot. */
  updateBookingAppointmentStatus: BookingAppointment;
  /** Change how the clinic takes the initial fee (online consult v2 §3.3). The clinic owner only. */
  updateBookingPaymentSettings: BookingPaymentSettings;
  /** Change visit lengths and offered forms. The clinic owner only. */
  updateBookingSettings: BookingSettings;
  /** Update an existing facility by ID. */
  updateFacility: Facility;
  /** Update an existing healthcare professional by ID. */
  updateHealthcareProfessional: HealthcareProfessional;
  /** Save the claimant's name, title, and attestation on a draft claim. */
  updateListingClaim: ListingClaim;
  /** Save the fields a verified owner changes at once. */
  updateManagedListing: ManagedListing;
  /** Save the fields a doctor changes at once on their own profile. */
  updateMyProfessionalProfile: MyProfessionalProfile;
  /** Update an existing submission by ID. */
  updateSubmission: Submission;
  /** Update an existing user by ID. */
  updateUser: User;
  /** Withdraw your own pending change request. */
  withdrawListingChangeRequest: ListingChangeRequest;
  /** Withdraw a draft or pending claim. */
  withdrawListingClaim: ListingClaim;
};


export type MutationArchiveFacilityArgs = {
  id: Scalars['ID']['input'];
  reason: Scalars['String']['input'];
};


export type MutationArchiveHealthcareProfessionalArgs = {
  id: Scalars['ID']['input'];
  reason: Scalars['String']['input'];
};


export type MutationBookingUploadDownloadUrlArgs = {
  disposition?: InputMaybe<BookingUploadDisposition>;
  uploadId: Scalars['ID']['input'];
};


export type MutationCancelBookingByTokenArgs = {
  input: CancelBookingByTokenInput;
};


export type MutationConfirmFacilityPlaceIdArgs = {
  facilityId: Scalars['ID']['input'];
  placeId: Scalars['String']['input'];
};


export type MutationConfirmListingClaimContactCodeArgs = {
  claimId: Scalars['ID']['input'];
  code: Scalars['String']['input'];
};


export type MutationCreateBookingUploadUrlArgs = {
  input: CreateBookingUploadUrlInput;
};


export type MutationCreateClinicAvailabilityClosureArgs = {
  input: CreateClinicAvailabilityClosureInput;
};


export type MutationCreateClinicAvailabilityWindowArgs = {
  input: CreateClinicAvailabilityWindowInput;
};


export type MutationCreateFacilityArgs = {
  input: CreateFacilityInput;
};


export type MutationCreateHealthcareProfessionalArgs = {
  input: CreateHealthcareProfessionalInput;
};


export type MutationCreateListingClaimDocumentUploadUrlArgs = {
  input: CreateListingClaimDocumentUploadUrlInput;
};


export type MutationCreatePaymentQrUploadUrlArgs = {
  input: CreatePaymentQrUploadUrlInput;
};


export type MutationCreateSubmissionArgs = {
  input: CreateSubmissionInput;
};


export type MutationCreateUserArgs = {
  input: CreateUserInput;
};


export type MutationDecideListingChangeRequestArgs = {
  input: DecideListingChangeRequestInput;
};


export type MutationDecideListingClaimArgs = {
  input: DecideListingClaimInput;
};


export type MutationDecideProfessionalLicenseArgs = {
  input: DecideProfessionalLicenseInput;
};


export type MutationDeleteClinicAvailabilityClosureArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteClinicAvailabilityWindowArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteClinicInterpreterArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteHealthcareProfessionalArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteSubmissionArgs = {
  id: Scalars['ID']['input'];
};


export type MutationHideFacilityArgs = {
  id: Scalars['ID']['input'];
  reason: Scalars['String']['input'];
};


export type MutationInviteClinicMemberArgs = {
  input: InviteClinicMemberInput;
};


export type MutationInviteProfessionalArgs = {
  input: InviteProfessionalInput;
};


export type MutationRecordCityPlaceIdArgs = {
  cityId: Scalars['ID']['input'];
  placeId: Scalars['String']['input'];
};


export type MutationRemoveClinicMemberArgs = {
  id: Scalars['ID']['input'];
};


export type MutationRequestBookingSmsCodeArgs = {
  input: RequestBookingSmsCodeInput;
};


export type MutationRequestListingChangeArgs = {
  input: RequestListingChangeInput;
};


export type MutationRequestMyProfileChangeArgs = {
  input: RequestMyProfileChangeInput;
};


export type MutationSaveClinicInterpreterArgs = {
  input: SaveClinicInterpreterInput;
};


export type MutationSetBookingInterpretationArgs = {
  input: SetBookingInterpretationInput;
};


export type MutationSetBookingPlanArgs = {
  input: SetBookingPlanInput;
};


export type MutationSetBookingSmsArgs = {
  input: SetBookingSmsInput;
};


export type MutationSetClinicWeeklyHoursArgs = {
  input: SetClinicWeeklyHoursInput;
};


export type MutationSetListingClaimDocumentArgs = {
  input: SetListingClaimDocumentInput;
};


export type MutationStartListingClaimArgs = {
  facilityId: Scalars['ID']['input'];
};


export type MutationStartListingClaimCallArgs = {
  claimId: Scalars['ID']['input'];
};


export type MutationSubmitBookingArgs = {
  input: SubmitBookingInput;
};


export type MutationSubmitFacilityCorrectionArgs = {
  input: FacilityCorrectionInput;
};


export type MutationSubmitListingClaimArgs = {
  claimId: Scalars['ID']['input'];
};


export type MutationSubmitMyLicenseArgs = {
  input: SubmitMyLicenseInput;
};


export type MutationUnarchiveFacilityArgs = {
  id: Scalars['ID']['input'];
};


export type MutationUnarchiveHealthcareProfessionalArgs = {
  id: Scalars['ID']['input'];
};


export type MutationUnhideFacilityArgs = {
  id: Scalars['ID']['input'];
};


export type MutationUpdateBookingAppointmentStatusArgs = {
  input: UpdateBookingAppointmentStatusInput;
};


export type MutationUpdateBookingPaymentSettingsArgs = {
  input: UpdateBookingPaymentSettingsInput;
};


export type MutationUpdateBookingSettingsArgs = {
  input: UpdateBookingSettingsInput;
};


export type MutationUpdateFacilityArgs = {
  id: Scalars['ID']['input'];
  input: UpdateFacilityInput;
};


export type MutationUpdateHealthcareProfessionalArgs = {
  id: Scalars['ID']['input'];
  input: UpdateHealthcareProfessionalInput;
};


export type MutationUpdateListingClaimArgs = {
  input: UpdateListingClaimInput;
};


export type MutationUpdateManagedListingArgs = {
  input: UpdateManagedListingInput;
};


export type MutationUpdateMyProfessionalProfileArgs = {
  input: UpdateMyProfessionalProfileInput;
};


export type MutationUpdateSubmissionArgs = {
  id: Scalars['ID']['input'];
  input: UpdateSubmissionInput;
};


export type MutationUpdateUserArgs = {
  id: Scalars['ID']['input'];
  input: UpdateUserInput;
};


export type MutationWithdrawListingChangeRequestArgs = {
  requestId: Scalars['ID']['input'];
};


export type MutationWithdrawListingClaimArgs = {
  claimId: Scalars['ID']['input'];
};

/** The signed-in doctor's own profile account. */
export type MyProfessionalProfile = {
  __typename?: 'MyProfessionalProfile';
  /** The moderator's reason on a rejected license. */
  licenseDecisionNote?: Maybe<Scalars['String']['output']>;
  licenseStatus: ProfessionalLicenseStatus;
  /** The name or license change waiting for a moderator. */
  pendingChange?: Maybe<ListingChangeRequest>;
  professionalId: Scalars['ID']['output'];
};

/** Moderator queue for a professional's two names (#282). Saving names in moderation confirms them. */
export enum NameReviewStatus {
  /** A moderator saved both names. */
  Confirmed = 'CONFIRMED',
  /** The romaji or Japanese name was generated or is missing. A moderator checks it. */
  NeedsReview = 'NEEDS_REVIEW'
}

/** The type of entity affected by an audited action. */
export enum ObjectType {
  /** A facility entity. */
  Facility = 'Facility',
  /** A healthcare professional entity. */
  HealthcareProfessional = 'HealthcareProfessional',
  /** A submission entity. */
  Submission = 'Submission'
}

/** How many open corrections (new or under review) one facility has. */
export type OpenCorrectionCount = {
  __typename?: 'OpenCorrectionCount';
  /** Open corrections on that facility. */
  count: Scalars['Int']['output'];
  /** The facility the corrections are about. */
  facilityId: Scalars['ID']['output'];
};

/** The day an opening-hours block applies to (#294). PUBLIC_HOLIDAY is a Japanese national holiday. */
export enum OpeningDay {
  Friday = 'FRIDAY',
  Monday = 'MONDAY',
  PublicHoliday = 'PUBLIC_HOLIDAY',
  Saturday = 'SATURDAY',
  Sunday = 'SUNDAY',
  Thursday = 'THURSDAY',
  Tuesday = 'TUESDAY',
  Wednesday = 'WEDNESDAY'
}

/**
 * One block of a facility's published opening hours, in Japan time (#294).
 * Times are HH:MM on a 24-hour clock. closes is after opens, and may be 24:00.
 */
export type OpeningHours = {
  __typename?: 'OpeningHours';
  closes: Scalars['String']['output'];
  day: OpeningDay;
  opens: Scalars['String']['output'];
};

/** One opening-hours block. A day has at most four blocks, and blocks on one day do not overlap. */
export type OpeningHoursInput = {
  closes: Scalars['String']['input'];
  day: OpeningDay;
  opens: Scalars['String']['input'];
};

/** Specifies a field and direction to order query results by. */
export type OrderBy = {
  /** The name of the field to sort by (e.g. 'createdDate', 'nameEn'). */
  fieldToOrder: Scalars['String']['input'];
  /** The direction to sort (ascending or descending). */
  orderDirection: OrderDirection;
};

/** Sort direction for ordering query results. */
export enum OrderDirection {
  /** Ascending order (A-Z, oldest first, lowest first). */
  Asc = 'asc',
  /** Descending order (Z-A, newest first, highest first). */
  Desc = 'desc'
}

export type PatientBankDetails = {
  __typename?: 'PatientBankDetails';
  accountHolder: Scalars['String']['output'];
  accountNumber: Scalars['String']['output'];
  accountType: BookingBankAccountType;
  bankBranch: Scalars['String']['output'];
  bankName: Scalars['String']['output'];
};

/** What the patient sees on the private cancel page. No answers are returned. */
export type PatientBookingView = {
  __typename?: 'PatientBookingView';
  branding?: Maybe<ClinicBranding>;
  canCancel: Scalars['Boolean']['output'];
  /** Id for the clinic's Book page (/book/{clinicId}), to book again after a cancel. Not secret: the Book URL carries it. */
  clinicId?: Maybe<Scalars['ID']['output']>;
  /** The clinic's English name. Every reader who is not Japanese sees this. */
  clinicName: Scalars['String']['output'];
  /** The clinic site's Japanese (ja-JP) name for Japanese readers, else clinicName. */
  clinicNameJa: Scalars['String']['output'];
  endsAt?: Maybe<Scalars['String']['output']>;
  /** How to pay, while the visit waits for payment. Null in any other status. */
  payment?: Maybe<PatientPaymentInstructions>;
  startsAt?: Maybe<Scalars['String']['output']>;
  status?: Maybe<BookingAppointmentStatus>;
};

/**
 * The clinic's instructions for the method the patient chose, as the pending-payment email
 * gives them. Each part is null when the clinic has not set what the method needs.
 */
export type PatientPaymentInstructions = {
  __typename?: 'PatientPaymentInstructions';
  /** The account for a bank transfer, in Japanese as the bank shows it. */
  bank?: Maybe<PatientBankDetails>;
  /** True when the clinic sends the card link itself. */
  cardSentByStaff: Scalars['Boolean']['output'];
  /** The clinic's card payment link, for a credit card visit. */
  cardUrl?: Maybe<Scalars['String']['output']>;
  feeJpy?: Maybe<Scalars['Int']['output']>;
  /** Null when the answer is not a known method. */
  method?: Maybe<BookingPaymentMethod>;
  /** The clinic's PayPay QR as a data: URL, for a PayPay visit. */
  payPayQrDataUrl?: Maybe<Scalars['String']['output']>;
};

/** Represents a payment method accepted at a healthcare facility. */
export type PaymentOption = {
  __typename?: 'PaymentOption';
  /**
   * Brands accepted for this type: Visa, Mastercard, American Express, JCB, Diners Club,
   * UnionPay, IC (Suica, PASMO), PayPay, or Other. Empty when the type has no brand or none is known.
   */
  paymentBrands?: Maybe<Array<Scalars['String']['output']>>;
  /** The general category of payment (e.g., 'Credit Card', 'Cash', 'Electronic Money'). */
  paymentType: PaymentType;
};

/** One payment type and its brands from the controlled list (#20). */
export type PaymentOptionsInput = {
  paymentBrands?: InputMaybe<Array<Scalars['String']['input']>>;
  paymentType: PaymentType;
};

/** A short-lived PUT for one PayPay QR image. */
export type PaymentQrUploadUrl = {
  __typename?: 'PaymentQrUploadUrl';
  expiresAt: Scalars['String']['output'];
  headers: Array<BookingUploadHeader>;
  /** Pass this to updateBookingPaymentSettings once the PUT has finished. */
  objectKey: Scalars['String']['output'];
  uploadUrl: Scalars['String']['output'];
};

/**
 * Payment types a healthcare facility accepts (#20). Japanese public insurance is
 * Facility.japaneseInsurance, not a payment type.
 */
export enum PaymentType {
  Cash = 'CASH',
  CreditCard = 'CREDIT_CARD',
  DebitCard = 'DEBIT_CARD',
  ElectronicMoney = 'ELECTRONIC_MONEY',
  QrCode = 'QR_CODE'
}

/** A physical address with bilingual (English and Japanese) fields. */
export type PhysicalAddress = {
  __typename?: 'PhysicalAddress';
  /** Primary address line in English. */
  addressLine1En: Scalars['String']['output'];
  /** Primary address line in Japanese. */
  addressLine1Ja: Scalars['String']['output'];
  /** Secondary address line in English (e.g. building, floor). */
  addressLine2En?: Maybe<Scalars['String']['output']>;
  /** Secondary address line in Japanese (e.g. building, floor). */
  addressLine2Ja?: Maybe<Scalars['String']['output']>;
  /** City name in English. */
  cityEn: Scalars['String']['output'];
  /** City name in Japanese. */
  cityJa: Scalars['String']['output'];
  /** Postal / zip code. */
  postalCode: Scalars['String']['output'];
  /** Prefecture name in English. */
  prefectureEn: Scalars['String']['output'];
  /** Prefecture name in Japanese. */
  prefectureJa: Scalars['String']['output'];
};

/** Input for providing a physical address with bilingual fields. */
export type PhysicalAddressInput = {
  /** Primary address line in English. */
  addressLine1En: Scalars['String']['input'];
  /** Primary address line in Japanese. */
  addressLine1Ja: Scalars['String']['input'];
  /** Secondary address line in English (e.g. building, floor). */
  addressLine2En: Scalars['String']['input'];
  /** Secondary address line in Japanese (e.g. building, floor). */
  addressLine2Ja: Scalars['String']['input'];
  /** City name in English. */
  cityEn: Scalars['String']['input'];
  /** City name in Japanese. */
  cityJa: Scalars['String']['input'];
  /** Postal / zip code. */
  postalCode: Scalars['String']['input'];
  /** Prefecture name in English. */
  prefectureEn: Scalars['String']['input'];
  /** Prefecture name in Japanese. */
  prefectureJa: Scalars['String']['input'];
};

export enum PlaceMatchConfidence {
  High = 'HIGH',
  Low = 'LOW'
}

/** A prefecture from the frozen key list. */
export type Prefecture = {
  __typename?: 'Prefecture';
  id: Scalars['ID']['output'];
  /** English key, for example Tokyo or Hyogo. */
  nameEn: Scalars['String']['output'];
  /** Japanese name, including 都, 道, 府, or 県. */
  nameJa: Scalars['String']['output'];
  /** Lowercase English key. */
  slug: Scalars['String']['output'];
};

/** A doctor's license number for a moderator to check in the MHLW 医師等資格確認検索. */
export type ProfessionalLicenseCheck = {
  __typename?: 'ProfessionalLicenseCheck';
  accountId: Scalars['ID']['output'];
  /** The clinic whose owner invited the doctor. */
  invitedByFacilityId: Scalars['ID']['output'];
  names: Array<LocalizedName>;
  professionalId: Scalars['ID']['output'];
  registrationNumber: Scalars['String']['output'];
  registrationYear: Scalars['Int']['output'];
  submittedAt: Scalars['String']['output'];
};

export enum ProfessionalLicenseStatus {
  /** Waiting for a moderator to check it in the MHLW search. */
  Pending = 'PENDING',
  Rejected = 'REJECTED',
  /** No registration number yet, or no account. */
  Unsubmitted = 'UNSUBMITTED',
  Verified = 'VERIFIED'
}

export type Query = {
  __typename?: 'Query';
  /** Look up a single audit log entry by its ID. Returns null if not found. */
  auditLog?: Maybe<AuditLog>;
  /**
   * Open appointment starts that fit the requested duration inside staff availability.
   * Times are ISO 8601 UTC. The range must be 16 days or shorter.
   * With practitionerId, only that doctor's times. Without it, times any doctor who
   * speaks every language in spokenLanguages has free, plus clinic time.
   */
  availableBookingStarts: Array<Scalars['String']['output']>;
  /**
   * Cities with at least one facility linked to them, most facilities first.
   * Pass a prefecture key or Japanese name to filter. An unknown prefecture is rejected.
   */
  availableCities: Array<AvailableCity>;
  /**
   * Prefectures that have at least one facility with an address, most facilities first.
   * Counted from the directory on each read, so a new prefecture appears without a code change.
   * The count matches what the facilities prefecture filter returns.
   */
  availablePrefectures: Array<AvailablePrefecture>;
  /**
   * Specialties practiced by at least one healthcare professional linked to a facility,
   * most facilities first, then most professionals.
   * Pass a prefecture key or Japanese name to count only professionals at facilities there.
   */
  availableSpecialties: Array<AvailableSpecialty>;
  /**
   * Whether this visitor may send a booking request. Booking is offered only to people
   * in Japan (CloudFront's viewer country). Always true in local development and tests.
   * submitBooking and createBookingUploadUrl refuse with BOOKING_REGION_UNAVAILABLE otherwise.
   */
  bookingAvailable: Scalars['Boolean']['output'];
  /**
   * One clinic for the dashboard header. Needs a clinic scope: an admin's clinic-account scope or a
   * member's own-clinic booking scope. Anyone else gets UNAUTHORIZED (403). With a scope, null when
   * the user may not open this clinic or it does not exist.
   */
  bookingClinic?: Maybe<BookingClinic>;
  /** Every clinic set up for booking, for the admin clinic-account picker. Admins only. Reads no bookings (#192). */
  bookingClinics: Array<BookingClinic>;
  /** Columns a clinic member may export for this clinic (#207). */
  bookingExportColumns: Array<BookingExportColumn>;
  /**
   * The booking intake form for a directory facility or hosted clinic.
   * Pass a facility id, clinic site id, or slug. Unknown clinics are null.
   * Open to a signed-out visitor. create:bookings is on the anonymous user role.
   */
  bookingForm?: Maybe<BookingForm>;
  /** Intake form types a clinic may offer. */
  bookingFormTypes: Array<BookingFormType>;
  /** How one clinic takes the initial fee. Clinic members only. Null when the clinic saved none. */
  bookingPaymentSettings?: Maybe<BookingPaymentSettings>;
  /** Booking options for one clinic. Clinic members, and admins setting up the clinic (no patient data). */
  bookingSettings?: Maybe<BookingSettings>;
  /** Staff read-only detail for one booking submission. */
  bookingSubmission?: Maybe<BookingSubmissionDetail>;
  /**
   * Staff list of booking submissions, limited to the clinics the user is a member of.
   * Being an admin adds no clinic (#192).
   */
  bookingSubmissions: Array<BookingSubmissionListItem>;
  /**
   * One clinic's booking requests as a CSV or Excel file (#207). Owners and staff of that clinic only.
   * Purged answers and uploads are left out, and files are never included. Each call is access-logged.
   */
  bookingSubmissionsExport: BookingExportFile;
  bookingSubmissionsTotalCount: Scalars['Int']['output'];
  /** Every current municipality. Pass a prefecture key or Japanese name to filter. */
  cities: Array<City>;
  /** Facilities published under one city. Unresolved locations are excluded. */
  cityFacilities: Array<Facility>;
  /** Appointments on one clinic calendar. The range must be 62 days or shorter. */
  clinicAppointments: Array<BookingAppointment>;
  /** Closures on one clinic calendar. The range must be 62 days or shorter. */
  clinicAvailabilityClosures: Array<ClinicAvailabilityClosure>;
  /** Staff availability windows for the calendar editor. */
  clinicAvailabilityWindows: Array<ClinicAvailabilityWindow>;
  /** A clinic's interpreters (#205). Clinic members only. */
  clinicInterpreters: Array<ClinicInterpreter>;
  /** Invited and signed-in members of one clinic. Owners and admins only. */
  clinicMembers: Array<ClinicMember>;
  /** Doctors at one clinic, for the schedule picker. Clinic members only. */
  clinicPractitioners: Array<BookingPractitioner>;
  /** A hosted clinic page. Drafts are null. The clean link is /clinic/{slug}. */
  clinicSite?: Maybe<ClinicSite>;
  /** Hosted clinics that are in preview or published. Drafts are omitted. */
  clinicSites: Array<ClinicSiteSummary>;
  /** Every schedule's usual week in Japan time. Clinic members only. */
  clinicWeeklyHours: Array<ClinicWeeklyHours>;
  /** Roles and effective API scopes for the authenticated user (always allowed when a user context exists). */
  currentUserAccess: CurrentUserAccess;
  /** Search for facilities matching the given filters. Returns an empty list if no matches. */
  facilities: Array<Facility>;
  /** Get the total count of facilities matching the given filters. Useful for pagination. */
  facilitiesTotalCount: Scalars['Int']['output'];
  /** Look up a single facility by its unique ID. Returns null if not found. */
  facility?: Maybe<Facility>;
  /**
   * The facility that already stores this Google place id.
   * Null when the id is unknown or we have no matching row.
   */
  facilityByGooglePlaceId?: Maybe<Facility>;
  /**
   * The clinic this Maps link already is.
   * A short iPhone link, a place id, and a feature id are the same check.
   * Null when the link does not match one clinic.
   */
  facilityMatchingMapsUrl?: Maybe<Facility>;
  /** Look up a single healthcare professional by their unique ID. Returns null if not found. */
  healthcareProfessional?: Maybe<HealthcareProfessional>;
  /** Search for healthcare professionals matching the given filters. Returns an empty list if no matches. */
  healthcareProfessionals: Array<HealthcareProfessional>;
  /** Get the total count of healthcare professionals matching the given filters. Useful for pagination. */
  healthcareProfessionalsTotalCount: Scalars['Int']['output'];
  /**
   * Spoken-language codes with labels. By default only the search facets, the published allowlist, in
   * that order. With publishedOnly false, every Locale value, the facets first.
   */
  languages: Array<LanguageDefinition>;
  /** Owner and doctor changes waiting for a moderator, oldest first. At most 200. */
  listingChangeRequests: Array<ListingChangeRequest>;
  /** A 5-minute link to the claim's document. Moderators only. */
  listingClaimDocumentUrl?: Maybe<Scalars['String']['output']>;
  /** One listing claim for a moderator. */
  listingClaimReview?: Maybe<ListingClaimReview>;
  /** Listing claims for moderators, oldest first. At most 200. */
  listingClaims: Array<ListingClaimReview>;
  /** One managed listing. Null when the user does not manage it. */
  managedListing?: Maybe<ManagedListing>;
  /**
   * Live place details for a Maps link on an open form.
   * Nothing in this response is saved.
   */
  mapsPlacePreview?: Maybe<MapsPlacePreview>;
  /** Clinics the signed-in user belongs to. Claims a pending invite for a verified email. */
  myBookingClinics: Array<BookingClinic>;
  /** The signed-in user's own listing claims, newest first. */
  myListingClaims: Array<ListingClaim>;
  /**
   * Listings the signed-in user manages: claimed owner or staff at a verified clinic. Claims pending
   * clinic and doctor invites for a verified email.
   */
  myListings: Array<ManagedListing>;
  /** The signed-in doctor's profile account. Null when the user has none. */
  myProfessionalProfile?: Maybe<MyProfessionalProfile>;
  /**
   * Open corrections (new or under review) on each of these facilities, so the moderation queue
   * can show that a clinic has more than one report. At most 100 ids. A facility with none is left out.
   */
  openCorrectionCounts: Array<OpenCorrectionCount>;
  /** The patient's own booking, found by the private token from the email link. */
  patientBooking?: Maybe<PatientBookingView>;
  /** Prefectures this server owns. One row per prefecture in the frozen key list. */
  prefectures: Array<Prefecture>;
  /** Doctor license numbers waiting for a moderator, oldest first. At most 200. */
  professionalLicenseChecks: Array<ProfessionalLicenseCheck>;
  /**
   * Languages a search facet may offer. This is the published allowlist, not every Locale value.
   * @deprecated Use languages, which returns the same codes with names.
   */
  publishedLanguages: Array<Locale>;
  /**
   * Every Specialty value with English and Japanese labels and its categories, in display order.
   * Use it instead of introspecting the enum.
   */
  specialties: Array<SpecialtyDefinition>;
  /** Every SpecialtyCategory value with English and Japanese labels and the specialties it holds. */
  specialtyCategories: Array<SpecialtyCategoryDefinition>;
  /** Look up a single submission by its unique ID. Returns null if not found. */
  submission?: Maybe<Submission>;
  /** Search for submissions matching the given filters. Returns an empty list if no matches. */
  submissions: Array<Submission>;
  /** Get the total count of submissions matching the given filters. Useful for pagination. */
  submissionsTotalCount: Scalars['Int']['output'];
  /**
   * Japan-only city suggestions from Places. The label is live Google text for this screen.
   * Do not store it. A suggestion with no city is not in our vocabulary.
   */
  suggestCities: Array<CitySuggestion>;
  /**
   * Live place candidates for a moderator. Nothing in this list is saved.
   * A coordinate by itself is not a match.
   */
  suggestFacilityPlaces: Array<FacilityPlaceCandidate>;
  /** Look up a single user by their unique ID. Returns null if not found. */
  user?: Maybe<User>;
};


export type QueryAuditLogArgs = {
  id?: InputMaybe<Scalars['ID']['input']>;
};


export type QueryAvailableBookingStartsArgs = {
  clinicSiteId: Scalars['ID']['input'];
  durationMinutes?: InputMaybe<Scalars['Int']['input']>;
  from: Scalars['String']['input'];
  practitionerId?: InputMaybe<Scalars['ID']['input']>;
  spokenLanguages?: InputMaybe<Array<Locale>>;
  to: Scalars['String']['input'];
};


export type QueryAvailableCitiesArgs = {
  prefecture?: InputMaybe<Scalars['String']['input']>;
};


export type QueryAvailableSpecialtiesArgs = {
  prefecture?: InputMaybe<Scalars['String']['input']>;
};


export type QueryBookingClinicArgs = {
  facilityId: Scalars['ID']['input'];
};


export type QueryBookingExportColumnsArgs = {
  facilityId: Scalars['ID']['input'];
};


export type QueryBookingFormArgs = {
  clinicSiteId: Scalars['ID']['input'];
  formId?: InputMaybe<Scalars['String']['input']>;
};


export type QueryBookingPaymentSettingsArgs = {
  facilityId: Scalars['ID']['input'];
};


export type QueryBookingSettingsArgs = {
  facilityId: Scalars['ID']['input'];
};


export type QueryBookingSubmissionArgs = {
  id: Scalars['ID']['input'];
};


export type QueryBookingSubmissionsArgs = {
  filters: BookingSubmissionSearchFilters;
};


export type QueryBookingSubmissionsExportArgs = {
  input: BookingExportInput;
};


export type QueryBookingSubmissionsTotalCountArgs = {
  filters: BookingSubmissionSearchFilters;
};


export type QueryCitiesArgs = {
  prefecture?: InputMaybe<Scalars['String']['input']>;
};


export type QueryCityFacilitiesArgs = {
  citySlug: Scalars['String']['input'];
  prefecture: Scalars['String']['input'];
};


export type QueryClinicAppointmentsArgs = {
  clinicId: Scalars['ID']['input'];
  from: Scalars['String']['input'];
  to: Scalars['String']['input'];
};


export type QueryClinicAvailabilityClosuresArgs = {
  clinicId: Scalars['ID']['input'];
  from: Scalars['String']['input'];
  to: Scalars['String']['input'];
};


export type QueryClinicAvailabilityWindowsArgs = {
  clinicSiteId: Scalars['ID']['input'];
  from: Scalars['String']['input'];
  to: Scalars['String']['input'];
};


export type QueryClinicInterpretersArgs = {
  facilityId: Scalars['ID']['input'];
};


export type QueryClinicMembersArgs = {
  facilityId: Scalars['ID']['input'];
};


export type QueryClinicPractitionersArgs = {
  clinicId: Scalars['ID']['input'];
};


export type QueryClinicSiteArgs = {
  slug: Scalars['String']['input'];
};


export type QueryClinicWeeklyHoursArgs = {
  clinicId: Scalars['ID']['input'];
};


export type QueryFacilitiesArgs = {
  filters: FacilitySearchFilters;
};


export type QueryFacilitiesTotalCountArgs = {
  filters: FacilitySearchFilters;
};


export type QueryFacilityArgs = {
  id: Scalars['ID']['input'];
};


export type QueryFacilityByGooglePlaceIdArgs = {
  placeId: Scalars['String']['input'];
};


export type QueryFacilityMatchingMapsUrlArgs = {
  url: Scalars['String']['input'];
};


export type QueryHealthcareProfessionalArgs = {
  id: Scalars['ID']['input'];
};


export type QueryHealthcareProfessionalsArgs = {
  filters: HealthcareProfessionalSearchFilters;
};


export type QueryHealthcareProfessionalsTotalCountArgs = {
  filters: HealthcareProfessionalSearchFilters;
};


export type QueryLanguagesArgs = {
  publishedOnly?: InputMaybe<Scalars['Boolean']['input']>;
};


export type QueryListingChangeRequestsArgs = {
  status: ListingChangeRequestStatus;
};


export type QueryListingClaimDocumentUrlArgs = {
  claimId: Scalars['ID']['input'];
};


export type QueryListingClaimReviewArgs = {
  claimId: Scalars['ID']['input'];
};


export type QueryListingClaimsArgs = {
  status: ListingClaimStatus;
};


export type QueryManagedListingArgs = {
  facilityId: Scalars['ID']['input'];
};


export type QueryMapsPlacePreviewArgs = {
  languageCode?: InputMaybe<Scalars['String']['input']>;
  url: Scalars['String']['input'];
};


export type QueryOpenCorrectionCountsArgs = {
  facilityIds: Array<Scalars['ID']['input']>;
};


export type QueryPatientBookingArgs = {
  token: Scalars['String']['input'];
};


export type QuerySubmissionArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySubmissionsArgs = {
  filters: SubmissionSearchFilters;
};


export type QuerySubmissionsTotalCountArgs = {
  filters: SubmissionSearchFilters;
};


export type QuerySuggestCitiesArgs = {
  input: Scalars['String']['input'];
};


export type QuerySuggestFacilityPlacesArgs = {
  address?: InputMaybe<Scalars['String']['input']>;
  languageCode?: InputMaybe<Scalars['String']['input']>;
  latitude?: InputMaybe<Scalars['Float']['input']>;
  longitude?: InputMaybe<Scalars['Float']['input']>;
  nameEn?: InputMaybe<Scalars['String']['input']>;
  nameJa?: InputMaybe<Scalars['String']['input']>;
  url?: InputMaybe<Scalars['String']['input']>;
};


export type QueryUserArgs = {
  id: Scalars['ID']['input'];
};

/** Describes a relationship change for an ID in a list — whether to add, update, or remove it. */
export type Relationship = {
  /** The action to perform on this relationship. */
  action: RelationshipAction;
  /** The ID of the related entity. */
  otherEntityId: Scalars['ID']['input'];
};

/** The action to perform on a relationship between entities. */
export enum RelationshipAction {
  /** Add a new relationship. */
  Create = 'CREATE',
  /** Remove the relationship. */
  Delete = 'DELETE',
  /** Update an existing relationship. */
  Update = 'UPDATE'
}

/**
 * Texts a one-time code to the patient's mobile before an SMS booking request (#483).
 * The clinic must offer SMS. Returns no code and no phone number.
 */
export type RequestBookingSmsCodeInput = {
  /** Facility id, clinic site id, or clinic site slug. */
  clinicSiteId: Scalars['ID']['input'];
  /** The patient ticked "I am currently in Japan". Must be true. */
  confirmedInJapan: Scalars['Boolean']['input'];
  /** The Book page locale, for the text's language. */
  locale: Scalars['String']['input'];
  /** The phone answer the patient will submit. Must be a mobile number. */
  phone: Scalars['String']['input'];
};

/** Name, address, or pin changes. A moderator approves them. */
export type RequestListingChangeInput = {
  address?: InputMaybe<PhysicalAddressInput>;
  facilityId: Scalars['ID']['input'];
  /** A Google Maps link to the clinic's new place. Send with an address change. */
  googleMapsUrl?: InputMaybe<Scalars['String']['input']>;
  nameEn?: InputMaybe<Scalars['String']['input']>;
  nameJa?: InputMaybe<Scalars['String']['input']>;
  /** Up to 1,000 characters for the moderator. */
  note?: InputMaybe<Scalars['String']['input']>;
};

export type RequestMyProfileChangeInput = {
  /** Both names: romaji (en_US) and Japanese (ja_JP). professional-names.md. */
  names: Array<LocalizedNameInput>;
  /** Up to 1,000 characters for the moderator. */
  note?: InputMaybe<Scalars['String']['input']>;
};

export type SaveClinicInterpreterInput = {
  /** 1 to 20, or null for no limit. */
  capacity?: InputMaybe<Scalars['Int']['input']>;
  facilityId: Scalars['ID']['input'];
  /** The whole week. Empty: whenever the clinic is open. Blocks on one day that overlap or touch are joined. */
  hours: Array<ClinicWeeklyHoursInput>;
  /** Omit to add an interpreter. */
  id?: InputMaybe<Scalars['ID']['input']>;
  /** 1 to 80 characters. */
  label: Scalars['String']['input'];
  /** Null: every clinic language. Otherwise 1 to 20 languages. */
  languages?: InputMaybe<Array<Locale>>;
};

/** The schema version used for audit log serialization. */
export enum SchemaVersion {
  /** Version 1 of the audit log schema. */
  V1 = 'V1'
}

export type SetBookingInterpretationInput = {
  facilityId: Scalars['ID']['input'];
  offersInterpretation: Scalars['Boolean']['input'];
};

export type SetBookingPlanInput = {
  enabled: Scalars['Boolean']['input'];
  facilityId: Scalars['ID']['input'];
};

export type SetBookingSmsInput = {
  facilityId: Scalars['ID']['input'];
  offersSms: Scalars['Boolean']['input'];
};

export type SetClinicWeeklyHoursInput = {
  /** Facility id, clinic site id, or clinic site slug. */
  facilityId: Scalars['ID']['input'];
  /** The whole week. Blocks on one day with the same repeat that overlap or touch are joined. */
  hours: Array<ClinicScheduleHoursInput>;
  /** A doctor at this clinic. Null sets the clinic's own week. Other schedules are unchanged. */
  practitionerId?: InputMaybe<Scalars['ID']['input']>;
};

export type SetListingClaimDocumentInput = {
  claimId: Scalars['ID']['input'];
  kind: ListingClaimDocumentKind;
  objectKey: Scalars['String']['input'];
};

/** Medical specialties that a healthcare professional may practice. */
export enum Specialty {
  /** Allergy and Immunology */
  AllergyAndImmunology = 'ALLERGY_AND_IMMUNOLOGY',
  /** Anesthesiology */
  Anesthesiology = 'ANESTHESIOLOGY',
  /** Breast Surgery (乳腺外科) */
  BreastSurgery = 'BREAST_SURGERY',
  /** Cardiology */
  Cardiology = 'CARDIOLOGY',
  /** Cardiovascular Surgery (心臓血管外科) */
  CardiovascularSurgery = 'CARDIOVASCULAR_SURGERY',
  /** Child and Adolescent Psychiatry (児童精神科) */
  ChildPsychiatry = 'CHILD_PSYCHIATRY',
  /** Cosmetic Dermatology (美容皮膚科) */
  CosmeticDermatology = 'COSMETIC_DERMATOLOGY',
  /** Cosmetic Surgery */
  CosmeticSurgery = 'COSMETIC_SURGERY',
  /** Dentistry */
  Dentistry = 'DENTISTRY',
  /** Dermatology */
  Dermatology = 'DERMATOLOGY',
  /** Diagnostic Radiology */
  DiagnosticRadiology = 'DIAGNOSTIC_RADIOLOGY',
  /** Emergency Medicine */
  EmergencyMedicine = 'EMERGENCY_MEDICINE',
  /** Diabetes and Endocrinology (糖尿病・内分泌内科) */
  EndocrinologyAndDiabetes = 'ENDOCRINOLOGY_AND_DIABETES',
  /** Ear, Nose, and Throat (ENT) */
  EntSpecialist = 'ENT_SPECIALIST',
  /** Family Medicine */
  FamilyMedicine = 'FAMILY_MEDICINE',
  /** Gastroenterology, including 胃腸内科 and 内視鏡内科 (消化器内科) */
  Gastroenterology = 'GASTROENTEROLOGY',
  /** General Medicine */
  GeneralMedicine = 'GENERAL_MEDICINE',
  /** Geriatric Medicine (老年内科) */
  Geriatrics = 'GERIATRICS',
  /** Hematology (血液内科) */
  Hematology = 'HEMATOLOGY',
  /** Hepatology (肝臓内科) */
  Hepatology = 'HEPATOLOGY',
  /** Infectious Diseases */
  InfectiousDiseases = 'INFECTIOUS_DISEASES',
  /** Internal Medicine */
  InternalMedicine = 'INTERNAL_MEDICINE',
  /** Kampo, traditional Japanese herbal medicine (漢方内科) */
  KampoMedicine = 'KAMPO_MEDICINE',
  /** Medical Genetics */
  MedicalGenetics = 'MEDICAL_GENETICS',
  /** Medical Oncology (腫瘍内科) */
  MedicalOncology = 'MEDICAL_ONCOLOGY',
  /** Nephrology, including dialysis (腎臓内科) */
  Nephrology = 'NEPHROLOGY',
  /** Neurology */
  Neurology = 'NEUROLOGY',
  /** Neurosurgery (脳神経外科) */
  Neurosurgery = 'NEUROSURGERY',
  /** Nuclear Medicine */
  NuclearMedicine = 'NUCLEAR_MEDICINE',
  /** Obstetrics and Gynecology */
  ObstetricsAndGynecology = 'OBSTETRICS_AND_GYNECOLOGY',
  /** Ophthalmology */
  Ophthalmology = 'OPHTHALMOLOGY',
  /** Optometry */
  Optometry = 'OPTOMETRY',
  /** Oral Surgery (歯科口腔外科) */
  OralSurgery = 'ORAL_SURGERY',
  /** Orthodontics */
  Orthodontics = 'ORTHODONTICS',
  /** Orthopedic Surgery */
  OrthopedicSurgery = 'ORTHOPEDIC_SURGERY',
  /** Otolaryngology */
  Otolaryngology = 'OTOLARYNGOLOGY',
  /** Pain Medicine (ペインクリニック) */
  PainMedicine = 'PAIN_MEDICINE',
  /** Palliative Care (緩和ケア内科) */
  PalliativeCare = 'PALLIATIVE_CARE',
  /** Pathology */
  Pathology = 'PATHOLOGY',
  /** Pediatrics */
  Pediatrics = 'PEDIATRICS',
  /** Pediatric Dentistry (小児歯科) */
  PediatricDentistry = 'PEDIATRIC_DENTISTRY',
  /** Pediatric Surgery (小児外科) */
  PediatricSurgery = 'PEDIATRIC_SURGERY',
  /** Pharmacy */
  Pharmacy = 'PHARMACY',
  /** Physical Medicine and Rehabilitation */
  PhysicalMedicineAndRehabilitation = 'PHYSICAL_MEDICINE_AND_REHABILITATION',
  /** Physiotherapy */
  Physiotherapy = 'PHYSIOTHERAPY',
  /** Plastic Surgery */
  PlasticSurgery = 'PLASTIC_SURGERY',
  /** Preventive Medicine */
  PreventiveMedicine = 'PREVENTIVE_MEDICINE',
  /** Proctology */
  Proctology = 'PROCTOLOGY',
  /** Psychiatry */
  Psychiatry = 'PSYCHIATRY',
  /** Psychosomatic Medicine (心療内科) */
  PsychosomaticMedicine = 'PSYCHOSOMATIC_MEDICINE',
  /** Pulmonology, respiratory medicine (呼吸器内科) */
  Pulmonology = 'PULMONOLOGY',
  /** Radiation Oncology */
  RadiationOncology = 'RADIATION_ONCOLOGY',
  /** Reproductive Medicine, fertility (生殖医療) */
  ReproductiveMedicine = 'REPRODUCTIVE_MEDICINE',
  /** Rheumatology (リウマチ科) */
  Rheumatology = 'RHEUMATOLOGY',
  /** Sports Medicine */
  SportsMedicine = 'SPORTS_MEDICINE',
  /** General Surgery */
  Surgery = 'SURGERY',
  /** Traumatology */
  Traumatology = 'TRAUMATOLOGY',
  /** Urology */
  Urology = 'UROLOGY'
}

/** Grouping categories for medical specialties, used for filtering in the UI. */
export enum SpecialtyCategory {
  /** Allergy, immunity, and infection specialties. */
  AllergyImmunityAndInfection = 'ALLERGY_IMMUNITY_AND_INFECTION',
  /** Brain and nerve specialties. */
  BrainAndNerves = 'BRAIN_AND_NERVES',
  /** Cancer care, imaging, and diagnostic specialties. */
  CancerAndDiagnostics = 'CANCER_AND_DIAGNOSTICS',
  /** Children's health and pediatric specialties. */
  ChildrensHealth = 'CHILDRENS_HEALTH',
  /** Cosmetic and plastic surgery specialties. */
  CosmeticAndPlasticSurgery = 'COSMETIC_AND_PLASTIC_SURGERY',
  /** Dental specialties. */
  Dental = 'DENTAL',
  /** Dermatology specialties. */
  Dermatology = 'DERMATOLOGY',
  /** Diabetes, hormone, and kidney specialties. */
  DiabetesHormonesAndKidneys = 'DIABETES_HORMONES_AND_KIDNEYS',
  /** Digestive and liver specialties. */
  DigestiveHealth = 'DIGESTIVE_HEALTH',
  /** Emergency care. */
  EmergencyCare = 'EMERGENCY_CARE',
  /** Ear, Nose, and Throat specialties. */
  Ent = 'ENT',
  /** Eye and vision care specialties. */
  EyeAndVision = 'EYE_AND_VISION',
  /** Heart and circulation specialties. */
  HeartAndCirculation = 'HEART_AND_CIRCULATION',
  /** LGBTQ+ care: named services such as gender-affirming care. Matched by facility care services. */
  LgbtqCare = 'LGBTQ_CARE',
  /** Lung and breathing specialties. */
  LungsAndBreathing = 'LUNGS_AND_BREATHING',
  /** Men's health specialties. */
  MensHealth = 'MENS_HEALTH',
  /** Mental health specialties. */
  MentalHealth = 'MENTAL_HEALTH',
  /** Pharmacy and medical genetics. */
  PharmacyAndGenetics = 'PHARMACY_AND_GENETICS',
  /** Physical therapy specialties. */
  PhysicalTherapy = 'PHYSICAL_THERAPY',
  /** Primary care specialties. */
  PrimaryCare = 'PRIMARY_CARE',
  /** Sexual and reproductive health: STI and HIV care, PrEP and PEP, contraception, and abortion. Matched by facility care services. */
  SexualAndReproductiveHealth = 'SEXUAL_AND_REPRODUCTIVE_HEALTH',
  /** Sports medicine and rehabilitation specialties. */
  SportsAndRehab = 'SPORTS_AND_REHAB',
  /** General surgery and anesthesia. */
  SurgeryAndAnesthesia = 'SURGERY_AND_ANESTHESIA',
  /** Women's health specialties. */
  WomensHealth = 'WOMENS_HEALTH'
}

/** A browse category and the specialties it holds. */
export type SpecialtyCategoryDefinition = {
  __typename?: 'SpecialtyCategoryDefinition';
  code: SpecialtyCategory;
  nameEn: Scalars['String']['output'];
  nameJa: Scalars['String']['output'];
  /** The specialties in this category. The first is the one the site's category tile links to. */
  specialties: Array<Specialty>;
};

/** A medical specialty with its labels and the categories it is filed under. */
export type SpecialtyDefinition = {
  __typename?: 'SpecialtyDefinition';
  /** Categories this specialty is grouped under on the site. May be empty, and may hold more than one. */
  categories: Array<SpecialtyCategory>;
  code: Specialty;
  nameEn: Scalars['String']['output'];
  nameJa: Scalars['String']['output'];
};

/** A community-submitted suggestion for adding or updating a healthcare professional or facility. */
export type Submission = {
  __typename?: 'Submission';
  /** The visitor's report. Null unless kind is CORRECTION. */
  correction?: Maybe<FacilityCorrection>;
  /** ISO 8601 timestamp of when this submission was created. */
  createdDate: Scalars['String']['output'];
  /** Facility data included in this submission. */
  facility?: Maybe<FacilitySubmission>;
  /**
   * The directory facility the submitter picked, or the one approval linked the professional to.
   * On a CORRECTION this is the reported facility.
   */
  facilityId?: Maybe<Scalars['ID']['output']>;
  /** Google Maps URL for the facility associated with this submission. */
  googleMapsUrl: Scalars['String']['output'];
  /**
   * The healthcare professional approval created from this listing, or the first existing one the
   * moderator chose and approval linked. Null until then.
   */
  healthcareProfessionalId?: Maybe<Scalars['ID']['output']>;
  /** Name of the healthcare professional being submitted. */
  healthcareProfessionalName: Scalars['String']['output'];
  /** Healthcare professional data included in this submission. */
  healthcareProfessionals?: Maybe<Array<HealthcareProfessionalSubmission>>;
  /** Unique identifier for the submission. */
  id: Scalars['ID']['output'];
  /** Whether this submission has been approved by a moderator. */
  isApproved: Scalars['Boolean']['output'];
  /** Whether this submission has been rejected by a moderator. */
  isRejected: Scalars['Boolean']['output'];
  /** Whether this submission is currently under review by a moderator. */
  isUnderReview: Scalars['Boolean']['output'];
  /** LISTING for a new clinic or professional. CORRECTION for a visitor's report from a clinic page. */
  kind: SubmissionKind;
  /** Optional notes from the submitter or moderator. */
  notes?: Maybe<Scalars['String']['output']>;
  /** Languages spoken by the submitted healthcare professional. */
  spokenLanguages: Array<Locale>;
  /** ISO 8601 timestamp of the last update to this submission. */
  updatedDate: Scalars['String']['output'];
};

/** Whether a submission proposes a new listing or corrects a published facility. */
export enum SubmissionKind {
  /** A visitor's correction to a published facility, sent from the clinic page. */
  Correction = 'CORRECTION',
  /** A new clinic or professional for the directory. */
  Listing = 'LISTING'
}

/** A moderation queue: the kind and status one dashboard filter stands for. */
export enum SubmissionQueue {
  /** Approved listings and corrections. */
  Approved = 'APPROVED',
  /** Listings under review. */
  ForReview = 'FOR_REVIEW',
  /** New listings: sent, and not yet under review or decided. */
  New = 'NEW',
  /** Declined listings and corrections. */
  Rejected = 'REJECTED',
  /** Corrections nobody has decided: new or under review. */
  UserFeedback = 'USER_FEEDBACK'
}

/** Search filters for querying submissions. All filters are combined with AND logic. */
export type SubmissionSearchFilters = {
  /** Filter by creation date (ISO 8601). */
  createdDate?: InputMaybe<Scalars['String']['input']>;
  /** Filter to submissions about this facility, such as every report on one clinic. */
  facilityId?: InputMaybe<Scalars['ID']['input']>;
  /** Filter by Google Maps URL. */
  googleMapsUrl?: InputMaybe<Scalars['String']['input']>;
  /** Filter by healthcare professional name. */
  healthcareProfessionalName?: InputMaybe<Scalars['String']['input']>;
  /** Filter to approved submissions. */
  isApproved?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter to open submissions: new or under review. Use one status filter at a time. */
  isOpen?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter to new submissions: sent, and not yet under review or decided. */
  isPending?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter to rejected submissions. */
  isRejected?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter to submissions under review. */
  isUnderReview?: InputMaybe<Scalars['Boolean']['input']>;
  /** Filter to listings or to corrections. Omit for both. */
  kind?: InputMaybe<SubmissionKind>;
  /** Maximum number of results to return. */
  limit?: InputMaybe<Scalars['Int']['input']>;
  /** Number of results to skip for pagination. */
  offset?: InputMaybe<Scalars['Int']['input']>;
  /** Ordering rules for the results. */
  orderBy?: InputMaybe<Array<OrderBy>>;
  /**
   * One text query matched against the id, the professional's name, or the clinic's English or Japanese name.
   * Applied before pagination. Blank leaves the list unfiltered.
   */
  query?: InputMaybe<Scalars['String']['input']>;
  /** Filter to submissions in any of these queues. Omit or leave empty for every queue. Not with a status flag. */
  queues?: InputMaybe<Array<SubmissionQueue>>;
  /** Filter by spoken languages. */
  spokenLanguages?: InputMaybe<Array<Locale>>;
  /** Filter by last updated date (ISO 8601). */
  updatedDate?: InputMaybe<Scalars['String']['input']>;
};

export type SubmitBookingInput = {
  answers: Array<BookingAnswerInput>;
  /** Facility id, clinic site id, or clinic site slug. */
  clinicSiteId: Scalars['ID']['input'];
  /** The patient ticked "I am currently in Japan". Must be true. */
  confirmedInJapan: Scalars['Boolean']['input'];
  /** Visit length in minutes. Must be one of the clinic's allowedDurations. */
  durationMinutes?: InputMaybe<Scalars['Int']['input']>;
  formDefinitionId: Scalars['String']['input'];
  formVersion: Scalars['Int']['input'];
  /**
   * The patient consented to Find a Doc, Japan collecting the health information in this
   * form (current symptoms and past illnesses or chronic conditions) and providing it to
   * this clinic, the only named recipient, to arrange the consultation. Must be true. The
   * consent time and the server's current consent wording version are stored with the
   * request. The client does not send the version.
   */
  healthDataConsent: Scalars['Boolean']['input'];
  locale: Scalars['String']['input'];
  /**
   * Optional directory professional id at this facility. With no id, the visit goes
   * to a free doctor who speaks every language in spokenLanguages, or to clinic time.
   */
  practitionerId?: InputMaybe<Scalars['ID']['input']>;
  /** Optional service or appointment-type key from the Book URL. */
  service?: InputMaybe<Scalars['String']['input']>;
  /**
   * With smsOptIn, the six-digit code texted to the phone answer. A wrong code is SMS_CODE_INVALID;
   * one past its time, out of tries, or already used is SMS_CODE_EXPIRED.
   */
  smsCode?: InputMaybe<Scalars['String']['input']>;
  /**
   * The patient asked for SMS as well as email (#206). Omitted means false. Refused unless the
   * clinic offers SMS. When true the email answer is optional; one that is given is kept.
   */
  smsOptIn?: InputMaybe<Scalars['Boolean']['input']>;
  /**
   * With smsOptIn, the verificationId from requestBookingSmsCode for the phone answer at this
   * clinic. Refused with SMS_CODE_REQUIRED when missing.
   */
  smsVerificationId?: InputMaybe<Scalars['ID']['input']>;
  /** Languages the patient needs. At most 10. */
  spokenLanguages?: InputMaybe<Array<Locale>>;
  /** Required start inside a staff availability window. ISO 8601 UTC. */
  startsAt: Scalars['String']['input'];
};

export type SubmitMyLicenseInput = {
  /** 医籍登録番号: 1 to 6 digits. */
  registrationNumber: Scalars['String']['input'];
  /** The year of registration, as the MHLW search shows it. */
  registrationYear: Scalars['Int']['input'];
};

export type UpdateBookingAppointmentStatusInput = {
  appointmentId: Scalars['ID']['input'];
  reason?: InputMaybe<Scalars['String']['input']>;
  /**
   * CONFIRMED, DECLINED, CANCELLED, or COMPLETED. PENDING_PAYMENT marks a confirmed visit as unpaid
   * again, and sends the patient no email.
   */
  status: BookingAppointmentStatus;
};

/** Every field is saved as sent: a blank or omitted field clears that setting. */
export type UpdateBookingPaymentSettingsInput = {
  /** Up to 100 characters. */
  bankAccountHolder?: InputMaybe<Scalars['String']['input']>;
  /** 1 to 8 digits. */
  bankAccountNumber?: InputMaybe<Scalars['String']['input']>;
  bankAccountType?: InputMaybe<BookingBankAccountType>;
  /** Up to 100 characters. */
  bankBranch?: InputMaybe<Scalars['String']['input']>;
  /** Up to 100 characters. */
  bankName?: InputMaybe<Scalars['String']['input']>;
  cardMode: BookingCardPaymentMode;
  /** https only, up to 2048 characters. Required for FIXED_LINK. */
  cardUrl?: InputMaybe<Scalars['String']['input']>;
  facilityId: Scalars['ID']['input'];
  /** Whole yen, 0 or more. Null leaves the fee out of the email. */
  feeJpy?: InputMaybe<Scalars['Int']['input']>;
  /**
   * A new QR: the objectKey from createPaymentQrUploadUrl, after the upload finished.
   * Omit to keep the current QR.
   */
  payPayQrObjectKey?: InputMaybe<Scalars['String']['input']>;
  /** True removes the current QR. Ignored when payPayQrObjectKey is set. */
  removePayPayQr?: InputMaybe<Scalars['Boolean']['input']>;
};

export type UpdateBookingSettingsInput = {
  allowedDurations: Array<Scalars['Int']['input']>;
  /** One of allowedDurations. Omit for 30 minutes when offered, else the shortest. */
  defaultDuration?: InputMaybe<Scalars['Int']['input']>;
  facilityId: Scalars['ID']['input'];
  /** Known form ids. The first is the default. */
  formDefinitionIds: Array<Scalars['String']['input']>;
};

/** Input for updating an existing facility. All fields are optional — only provided fields are updated. */
export type UpdateFacilityInput = {
  /**
   * Send with additionalInfoJa. Null or blank in both clears the note.
   * Omit both to leave the stored note unchanged.
   */
  additionalInfoEn?: InputMaybe<Scalars['String']['input']>;
  /** Send with additionalInfoEn. */
  additionalInfoJa?: InputMaybe<Scalars['String']['input']>;
  /** Replacement service list, each once. An empty list clears it back to unknown. */
  careServices?: InputMaybe<Array<CareService>>;
  /** Id of a city in the vocabulary. Null clears the city and marks the row unresolved. */
  cityId?: InputMaybe<Scalars['ID']['input']>;
  /** Updated contact information. */
  contact?: InputMaybe<ContactInput>;
  /** Google place id. Optional, and not a Places payload. */
  googlePlaceId?: InputMaybe<Scalars['String']['input']>;
  /** Healthcare professional relationships to add, update, or remove. */
  healthcareProfessionalIds?: InputMaybe<Array<Relationship>>;
  /**
   * Send with japaneseInsuranceSource. Null with a null source clears it back to unknown.
   * Omit both to leave the stored value unchanged.
   */
  japaneseInsurance?: InputMaybe<JapaneseInsurance>;
  /** Optional. A link, or a short note such as a call to the clinic. At most 500 characters. */
  japaneseInsuranceSource?: InputMaybe<Scalars['String']['input']>;
  /** Updated latitude coordinate. Cleared when the facility becomes online. */
  mapLatitude?: InputMaybe<Scalars['Float']['input']>;
  /** Updated longitude coordinate. Cleared when the facility becomes online. */
  mapLongitude?: InputMaybe<Scalars['Float']['input']>;
  /** Updated name of the facility in English. */
  nameEn?: InputMaybe<Scalars['String']['input']>;
  /** Updated name of the facility in Japanese. */
  nameJa?: InputMaybe<Scalars['String']['input']>;
  /**
   * Optional. Set true only for an online facility with no street address.
   * Omit to leave the stored value unchanged.
   */
  online?: InputMaybe<Scalars['Boolean']['input']>;
  /** Replacement opening hours. An empty list clears them back to unknown. */
  openingHours?: InputMaybe<Array<OpeningHoursInput>>;
  /** Payment types and brands from the controlled list. Each type once. An empty list is unknown. */
  paymentOptions?: InputMaybe<Array<PaymentOptionsInput>>;
  /** Where this facility record came from. */
  source?: InputMaybe<FacilitySource>;
  /** Replacement published language list. An empty list clears it. Does not create a professional. */
  supportedLanguages?: InputMaybe<Array<Locale>>;
  /** CONFIRMED requires a cityId on the facility. */
  verificationStatus?: InputMaybe<FacilityVerificationStatus>;
};

/** Input for updating an existing healthcare professional. All fields are optional — only provided fields are updated. */
export type UpdateHealthcareProfessionalInput = {
  /** Updated free-text notes or instructions for patients. */
  additionalInfoForPatients?: InputMaybe<Scalars['String']['input']>;
  /** Updated degrees. */
  degrees?: InputMaybe<Array<Degree>>;
  /** Facility relationships to add, update, or remove. */
  facilityIds?: InputMaybe<Array<Relationship>>;
  /** Updated gender (#224). */
  gender?: InputMaybe<Gender>;
  /** CONFIRMED keeps a dual license. Omit this to classify the degrees you send. */
  licenseReview?: InputMaybe<LicenseReviewStatus>;
  /** Updated localized names. */
  names?: InputMaybe<Array<LocalizedNameInput>>;
  /** Updated specialties. */
  specialties?: InputMaybe<Array<Specialty>>;
  /** Updated spoken languages. */
  spokenLanguages?: InputMaybe<Array<Locale>>;
};

export type UpdateListingClaimInput = {
  /** Must be true: the claimant may act for this clinic and the documents are genuine. */
  attest: Scalars['Boolean']['input'];
  claimId: Scalars['ID']['input'];
  /** 1 to 100 characters. */
  claimantName: Scalars['String']['input'];
  /** 1 to 100 characters, such as 院長 or 事務長. */
  claimantTitle: Scalars['String']['input'];
};

/**
 * Fields a verified clinic owner changes at once. Every field is saved as sent. The site shows the
 * change after its next directory build.
 */
export type UpdateManagedListingInput = {
  /** Send with additionalInfoJa. Blank in both clears the note. */
  additionalInfoEn?: InputMaybe<Scalars['String']['input']>;
  additionalInfoJa?: InputMaybe<Scalars['String']['input']>;
  careServices: Array<CareService>;
  email?: InputMaybe<Scalars['String']['input']>;
  facilityId: Scalars['ID']['input'];
  openingHours: Array<OpeningHoursInput>;
  paymentOptions: Array<PaymentOptionsInput>;
  phone: Scalars['String']['input'];
  supportedLanguages: Array<Locale>;
  website?: InputMaybe<Scalars['String']['input']>;
};

/** Fields a doctor changes at once on their own profile. Every field is saved as sent. */
export type UpdateMyProfessionalProfileInput = {
  /** Up to 2,000 characters. */
  additionalInfoForPatients?: InputMaybe<Scalars['String']['input']>;
  gender?: InputMaybe<Gender>;
  specialties: Array<Specialty>;
  spokenLanguages: Array<Locale>;
};

/** Input for updating an existing submission. Used during the moderation review process. */
export type UpdateSubmissionInput = {
  /**
   * City a moderator chose for a CORRECTION, from the city vocabulary.
   * Refused on a LISTING. facility and healthcareProfessionals are refused on a CORRECTION.
   */
  correctionCityId?: InputMaybe<Scalars['ID']['input']>;
  /** Facility data to associate with this submission. */
  facility?: InputMaybe<CreateFacilityInput>;
  /** Updated Google Maps URL. */
  googleMapsUrl?: InputMaybe<Scalars['String']['input']>;
  /** Updated healthcare professional name. */
  healthcareProfessionalName?: InputMaybe<Scalars['String']['input']>;
  /** Healthcare professional data to associate with this submission. */
  healthcareProfessionals?: InputMaybe<Array<CreateHealthcareProfessionalInput>>;
  /** Set whether the submission is approved. */
  isApproved?: InputMaybe<Scalars['Boolean']['input']>;
  /** Set whether the submission is rejected. */
  isRejected?: InputMaybe<Scalars['Boolean']['input']>;
  /** Set whether the submission is under review. */
  isUnderReview?: InputMaybe<Scalars['Boolean']['input']>;
  /** Optional notes from the moderator. */
  notes?: InputMaybe<Scalars['String']['input']>;
  /** Updated spoken languages. */
  spokenLanguages?: InputMaybe<Array<Locale>>;
};

/** Input for updating an existing user. */
export type UpdateUserInput = {
  /** Updated display name. */
  displayName?: InputMaybe<Scalars['String']['input']>;
  /** Updated profile picture URL. */
  profilePicUrl?: InputMaybe<Scalars['String']['input']>;
};

/** A registered user of the Find a Doc platform. */
export type User = {
  __typename?: 'User';
  /** ISO 8601 timestamp of when this user was created. */
  createdDate: Scalars['String']['output'];
  /** Display name shown in the UI. */
  displayName?: Maybe<Scalars['String']['output']>;
  /** Unique identifier for the user. */
  id: Scalars['ID']['output'];
  /** URL of the user's profile picture. */
  profilePicUrl?: Maybe<Scalars['String']['output']>;
  /** ISO 8601 timestamp of the last update to this user. */
  updatedDate: Scalars['String']['output'];
};



export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;





/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = {
  ActionType: ActionType;
  ArchiveFilter: ArchiveFilter;
  AuditLog: ResolverTypeWrapper<AuditLog>;
  AvailableCity: ResolverTypeWrapper<AvailableCity>;
  AvailablePrefecture: ResolverTypeWrapper<AvailablePrefecture>;
  AvailableSpecialty: ResolverTypeWrapper<AvailableSpecialty>;
  BookingAnswerInput: BookingAnswerInput;
  BookingAnswerView: ResolverTypeWrapper<BookingAnswerView>;
  BookingAppointment: ResolverTypeWrapper<BookingAppointment>;
  BookingAppointmentStatus: BookingAppointmentStatus;
  BookingBankAccountType: BookingBankAccountType;
  BookingCancelledBy: BookingCancelledBy;
  BookingCardPaymentMode: BookingCardPaymentMode;
  BookingClinic: ResolverTypeWrapper<BookingClinic>;
  BookingExportColumn: ResolverTypeWrapper<BookingExportColumn>;
  BookingExportColumnGroup: BookingExportColumnGroup;
  BookingExportFile: ResolverTypeWrapper<BookingExportFile>;
  BookingExportFormat: BookingExportFormat;
  BookingExportInput: BookingExportInput;
  BookingExportLabel: BookingExportLabel;
  BookingFieldSensitivity: BookingFieldSensitivity;
  BookingForm: ResolverTypeWrapper<BookingForm>;
  BookingFormField: ResolverTypeWrapper<BookingFormField>;
  BookingFormFieldCondition: ResolverTypeWrapper<BookingFormFieldCondition>;
  BookingFormFieldOption: ResolverTypeWrapper<BookingFormFieldOption>;
  BookingFormFieldType: BookingFormFieldType;
  BookingFormInterpreter: ResolverTypeWrapper<BookingFormInterpreter>;
  BookingFormType: ResolverTypeWrapper<BookingFormType>;
  BookingPaymentMethod: BookingPaymentMethod;
  BookingPaymentSettings: ResolverTypeWrapper<BookingPaymentSettings>;
  BookingPhoneRegion: BookingPhoneRegion;
  BookingPractitioner: ResolverTypeWrapper<BookingPractitioner>;
  BookingSettings: ResolverTypeWrapper<BookingSettings>;
  BookingSmsCode: ResolverTypeWrapper<BookingSmsCode>;
  BookingSubmissionDetail: ResolverTypeWrapper<BookingSubmissionDetail>;
  BookingSubmissionListItem: ResolverTypeWrapper<BookingSubmissionListItem>;
  BookingSubmissionResult: ResolverTypeWrapper<BookingSubmissionResult>;
  BookingSubmissionSearchFilters: BookingSubmissionSearchFilters;
  BookingSubmissionStatus: BookingSubmissionStatus;
  BookingUploadDisposition: BookingUploadDisposition;
  BookingUploadDownloadUrl: ResolverTypeWrapper<BookingUploadDownloadUrl>;
  BookingUploadHeader: ResolverTypeWrapper<BookingUploadHeader>;
  BookingUploadUrl: ResolverTypeWrapper<BookingUploadUrl>;
  BookingUploadView: ResolverTypeWrapper<BookingUploadView>;
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  CancelBookingByTokenInput: CancelBookingByTokenInput;
  CareService: CareService;
  City: ResolverTypeWrapper<City>;
  CitySuggestion: ResolverTypeWrapper<CitySuggestion>;
  ClinicAvailabilityClosure: ResolverTypeWrapper<ClinicAvailabilityClosure>;
  ClinicAvailabilityWindow: ResolverTypeWrapper<ClinicAvailabilityWindow>;
  ClinicBranding: ResolverTypeWrapper<ClinicBranding>;
  ClinicInterpreter: ResolverTypeWrapper<ClinicInterpreter>;
  ClinicInterpreterHours: ResolverTypeWrapper<ClinicInterpreterHours>;
  ClinicMember: ResolverTypeWrapper<ClinicMember>;
  ClinicMemberRole: ClinicMemberRole;
  ClinicMembership: ResolverTypeWrapper<ClinicMembership>;
  ClinicMembershipRole: ClinicMembershipRole;
  ClinicScheduleHoursInput: ClinicScheduleHoursInput;
  ClinicSite: ResolverTypeWrapper<ClinicSite>;
  ClinicSiteCase: ResolverTypeWrapper<ClinicSiteCase>;
  ClinicSiteDoctor: ResolverTypeWrapper<ClinicSiteDoctor>;
  ClinicSiteDoctorCopy: ResolverTypeWrapper<ClinicSiteDoctorCopy>;
  ClinicSiteLanguage: ResolverTypeWrapper<ClinicSiteLanguage>;
  ClinicSiteLocale: ResolverTypeWrapper<ClinicSiteLocale>;
  ClinicSiteNotice: ResolverTypeWrapper<ClinicSiteNotice>;
  ClinicSitePlan: ResolverTypeWrapper<ClinicSitePlan>;
  ClinicSiteStatus: ClinicSiteStatus;
  ClinicSiteStep: ResolverTypeWrapper<ClinicSiteStep>;
  ClinicSiteSummary: ResolverTypeWrapper<ClinicSiteSummary>;
  ClinicSiteTheme: ResolverTypeWrapper<ClinicSiteTheme>;
  ClinicWeeklyHours: ResolverTypeWrapper<ClinicWeeklyHours>;
  ClinicWeeklyHoursInput: ClinicWeeklyHoursInput;
  ClinicWordmark: ResolverTypeWrapper<ClinicWordmark>;
  Contact: ResolverTypeWrapper<Contact>;
  ContactInput: ContactInput;
  CorrectionReporterRelation: CorrectionReporterRelation;
  CreateBookingUploadUrlInput: CreateBookingUploadUrlInput;
  CreateClinicAvailabilityClosureInput: CreateClinicAvailabilityClosureInput;
  CreateClinicAvailabilityWindowInput: CreateClinicAvailabilityWindowInput;
  CreateFacilityInput: CreateFacilityInput;
  CreateHealthcareProfessionalInput: CreateHealthcareProfessionalInput;
  CreateListingClaimDocumentUploadUrlInput: CreateListingClaimDocumentUploadUrlInput;
  CreatePaymentQrUploadUrlInput: CreatePaymentQrUploadUrlInput;
  CreateSubmissionInput: CreateSubmissionInput;
  CreateUserInput: CreateUserInput;
  CurrentUserAccess: ResolverTypeWrapper<CurrentUserAccess>;
  DecideListingChangeRequestInput: DecideListingChangeRequestInput;
  DecideListingClaimInput: DecideListingClaimInput;
  DecideProfessionalLicenseInput: DecideProfessionalLicenseInput;
  Degree: Degree;
  DeleteResult: ResolverTypeWrapper<DeleteResult>;
  Facility: ResolverTypeWrapper<Facility>;
  FacilityCorrection: ResolverTypeWrapper<FacilityCorrection>;
  FacilityCorrectionChanges: ResolverTypeWrapper<FacilityCorrectionChanges>;
  FacilityCorrectionInput: FacilityCorrectionInput;
  FacilityCorrectionReason: FacilityCorrectionReason;
  FacilityCorrectionResult: ResolverTypeWrapper<FacilityCorrectionResult>;
  FacilityPlaceCandidate: ResolverTypeWrapper<FacilityPlaceCandidate>;
  FacilitySearchFilters: FacilitySearchFilters;
  FacilitySource: FacilitySource;
  FacilitySubmission: ResolverTypeWrapper<FacilitySubmission>;
  FacilityVerificationStatus: FacilityVerificationStatus;
  Float: ResolverTypeWrapper<Scalars['Float']['output']>;
  Gender: Gender;
  HealthcareProfessional: ResolverTypeWrapper<HealthcareProfessional>;
  HealthcareProfessionalSearchFilters: HealthcareProfessionalSearchFilters;
  HealthcareProfessionalSubmission: ResolverTypeWrapper<HealthcareProfessionalSubmission>;
  HoursRecurrence: HoursRecurrence;
  HoursRepeat: ResolverTypeWrapper<HoursRepeat>;
  HoursRepeatInput: HoursRepeatInput;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  InviteClinicMemberInput: InviteClinicMemberInput;
  InviteProfessionalInput: InviteProfessionalInput;
  JapaneseInsurance: JapaneseInsurance;
  LanguageDefinition: ResolverTypeWrapper<LanguageDefinition>;
  LicenseReviewStatus: LicenseReviewStatus;
  ListingChangeRequest: ResolverTypeWrapper<ListingChangeRequest>;
  ListingChangeRequestStatus: ListingChangeRequestStatus;
  ListingClaim: ResolverTypeWrapper<ListingClaim>;
  ListingClaimDocumentKind: ListingClaimDocumentKind;
  ListingClaimDocumentUploadUrl: ResolverTypeWrapper<ListingClaimDocumentUploadUrl>;
  ListingClaimReview: ResolverTypeWrapper<ListingClaimReview>;
  ListingClaimStatus: ListingClaimStatus;
  Locale: Locale;
  LocalizedName: ResolverTypeWrapper<LocalizedName>;
  LocalizedNameInput: LocalizedNameInput;
  ManagedListing: ResolverTypeWrapper<ManagedListing>;
  ManagedProfessional: ResolverTypeWrapper<ManagedProfessional>;
  MapsPlacePreview: ResolverTypeWrapper<MapsPlacePreview>;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  MyProfessionalProfile: ResolverTypeWrapper<MyProfessionalProfile>;
  NameReviewStatus: NameReviewStatus;
  ObjectType: ObjectType;
  OpenCorrectionCount: ResolverTypeWrapper<OpenCorrectionCount>;
  OpeningDay: OpeningDay;
  OpeningHours: ResolverTypeWrapper<OpeningHours>;
  OpeningHoursInput: OpeningHoursInput;
  OrderBy: OrderBy;
  OrderDirection: OrderDirection;
  PatientBankDetails: ResolverTypeWrapper<PatientBankDetails>;
  PatientBookingView: ResolverTypeWrapper<PatientBookingView>;
  PatientPaymentInstructions: ResolverTypeWrapper<PatientPaymentInstructions>;
  PaymentOption: ResolverTypeWrapper<PaymentOption>;
  PaymentOptionsInput: PaymentOptionsInput;
  PaymentQrUploadUrl: ResolverTypeWrapper<PaymentQrUploadUrl>;
  PaymentType: PaymentType;
  PhysicalAddress: ResolverTypeWrapper<PhysicalAddress>;
  PhysicalAddressInput: PhysicalAddressInput;
  PlaceMatchConfidence: PlaceMatchConfidence;
  Prefecture: ResolverTypeWrapper<Prefecture>;
  ProfessionalLicenseCheck: ResolverTypeWrapper<ProfessionalLicenseCheck>;
  ProfessionalLicenseStatus: ProfessionalLicenseStatus;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  Relationship: Relationship;
  RelationshipAction: RelationshipAction;
  RequestBookingSmsCodeInput: RequestBookingSmsCodeInput;
  RequestListingChangeInput: RequestListingChangeInput;
  RequestMyProfileChangeInput: RequestMyProfileChangeInput;
  SaveClinicInterpreterInput: SaveClinicInterpreterInput;
  SchemaVersion: SchemaVersion;
  SetBookingInterpretationInput: SetBookingInterpretationInput;
  SetBookingPlanInput: SetBookingPlanInput;
  SetBookingSmsInput: SetBookingSmsInput;
  SetClinicWeeklyHoursInput: SetClinicWeeklyHoursInput;
  SetListingClaimDocumentInput: SetListingClaimDocumentInput;
  Specialty: Specialty;
  SpecialtyCategory: SpecialtyCategory;
  SpecialtyCategoryDefinition: ResolverTypeWrapper<SpecialtyCategoryDefinition>;
  SpecialtyDefinition: ResolverTypeWrapper<SpecialtyDefinition>;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  Submission: ResolverTypeWrapper<Submission>;
  SubmissionKind: SubmissionKind;
  SubmissionQueue: SubmissionQueue;
  SubmissionSearchFilters: SubmissionSearchFilters;
  SubmitBookingInput: SubmitBookingInput;
  SubmitMyLicenseInput: SubmitMyLicenseInput;
  UpdateBookingAppointmentStatusInput: UpdateBookingAppointmentStatusInput;
  UpdateBookingPaymentSettingsInput: UpdateBookingPaymentSettingsInput;
  UpdateBookingSettingsInput: UpdateBookingSettingsInput;
  UpdateFacilityInput: UpdateFacilityInput;
  UpdateHealthcareProfessionalInput: UpdateHealthcareProfessionalInput;
  UpdateListingClaimInput: UpdateListingClaimInput;
  UpdateManagedListingInput: UpdateManagedListingInput;
  UpdateMyProfessionalProfileInput: UpdateMyProfessionalProfileInput;
  UpdateSubmissionInput: UpdateSubmissionInput;
  UpdateUserInput: UpdateUserInput;
  User: ResolverTypeWrapper<User>;
};

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = {
  AuditLog: AuditLog;
  AvailableCity: AvailableCity;
  AvailablePrefecture: AvailablePrefecture;
  AvailableSpecialty: AvailableSpecialty;
  BookingAnswerInput: BookingAnswerInput;
  BookingAnswerView: BookingAnswerView;
  BookingAppointment: BookingAppointment;
  BookingClinic: BookingClinic;
  BookingExportColumn: BookingExportColumn;
  BookingExportFile: BookingExportFile;
  BookingExportInput: BookingExportInput;
  BookingExportLabel: BookingExportLabel;
  BookingForm: BookingForm;
  BookingFormField: BookingFormField;
  BookingFormFieldCondition: BookingFormFieldCondition;
  BookingFormFieldOption: BookingFormFieldOption;
  BookingFormInterpreter: BookingFormInterpreter;
  BookingFormType: BookingFormType;
  BookingPaymentSettings: BookingPaymentSettings;
  BookingPractitioner: BookingPractitioner;
  BookingSettings: BookingSettings;
  BookingSmsCode: BookingSmsCode;
  BookingSubmissionDetail: BookingSubmissionDetail;
  BookingSubmissionListItem: BookingSubmissionListItem;
  BookingSubmissionResult: BookingSubmissionResult;
  BookingSubmissionSearchFilters: BookingSubmissionSearchFilters;
  BookingUploadDownloadUrl: BookingUploadDownloadUrl;
  BookingUploadHeader: BookingUploadHeader;
  BookingUploadUrl: BookingUploadUrl;
  BookingUploadView: BookingUploadView;
  Boolean: Scalars['Boolean']['output'];
  CancelBookingByTokenInput: CancelBookingByTokenInput;
  City: City;
  CitySuggestion: CitySuggestion;
  ClinicAvailabilityClosure: ClinicAvailabilityClosure;
  ClinicAvailabilityWindow: ClinicAvailabilityWindow;
  ClinicBranding: ClinicBranding;
  ClinicInterpreter: ClinicInterpreter;
  ClinicInterpreterHours: ClinicInterpreterHours;
  ClinicMember: ClinicMember;
  ClinicMembership: ClinicMembership;
  ClinicScheduleHoursInput: ClinicScheduleHoursInput;
  ClinicSite: ClinicSite;
  ClinicSiteCase: ClinicSiteCase;
  ClinicSiteDoctor: ClinicSiteDoctor;
  ClinicSiteDoctorCopy: ClinicSiteDoctorCopy;
  ClinicSiteLanguage: ClinicSiteLanguage;
  ClinicSiteLocale: ClinicSiteLocale;
  ClinicSiteNotice: ClinicSiteNotice;
  ClinicSitePlan: ClinicSitePlan;
  ClinicSiteStep: ClinicSiteStep;
  ClinicSiteSummary: ClinicSiteSummary;
  ClinicSiteTheme: ClinicSiteTheme;
  ClinicWeeklyHours: ClinicWeeklyHours;
  ClinicWeeklyHoursInput: ClinicWeeklyHoursInput;
  ClinicWordmark: ClinicWordmark;
  Contact: Contact;
  ContactInput: ContactInput;
  CreateBookingUploadUrlInput: CreateBookingUploadUrlInput;
  CreateClinicAvailabilityClosureInput: CreateClinicAvailabilityClosureInput;
  CreateClinicAvailabilityWindowInput: CreateClinicAvailabilityWindowInput;
  CreateFacilityInput: CreateFacilityInput;
  CreateHealthcareProfessionalInput: CreateHealthcareProfessionalInput;
  CreateListingClaimDocumentUploadUrlInput: CreateListingClaimDocumentUploadUrlInput;
  CreatePaymentQrUploadUrlInput: CreatePaymentQrUploadUrlInput;
  CreateSubmissionInput: CreateSubmissionInput;
  CreateUserInput: CreateUserInput;
  CurrentUserAccess: CurrentUserAccess;
  DecideListingChangeRequestInput: DecideListingChangeRequestInput;
  DecideListingClaimInput: DecideListingClaimInput;
  DecideProfessionalLicenseInput: DecideProfessionalLicenseInput;
  DeleteResult: DeleteResult;
  Facility: Facility;
  FacilityCorrection: FacilityCorrection;
  FacilityCorrectionChanges: FacilityCorrectionChanges;
  FacilityCorrectionInput: FacilityCorrectionInput;
  FacilityCorrectionResult: FacilityCorrectionResult;
  FacilityPlaceCandidate: FacilityPlaceCandidate;
  FacilitySearchFilters: FacilitySearchFilters;
  FacilitySubmission: FacilitySubmission;
  Float: Scalars['Float']['output'];
  HealthcareProfessional: HealthcareProfessional;
  HealthcareProfessionalSearchFilters: HealthcareProfessionalSearchFilters;
  HealthcareProfessionalSubmission: HealthcareProfessionalSubmission;
  HoursRepeat: HoursRepeat;
  HoursRepeatInput: HoursRepeatInput;
  ID: Scalars['ID']['output'];
  Int: Scalars['Int']['output'];
  InviteClinicMemberInput: InviteClinicMemberInput;
  InviteProfessionalInput: InviteProfessionalInput;
  LanguageDefinition: LanguageDefinition;
  ListingChangeRequest: ListingChangeRequest;
  ListingClaim: ListingClaim;
  ListingClaimDocumentUploadUrl: ListingClaimDocumentUploadUrl;
  ListingClaimReview: ListingClaimReview;
  LocalizedName: LocalizedName;
  LocalizedNameInput: LocalizedNameInput;
  ManagedListing: ManagedListing;
  ManagedProfessional: ManagedProfessional;
  MapsPlacePreview: MapsPlacePreview;
  Mutation: Record<PropertyKey, never>;
  MyProfessionalProfile: MyProfessionalProfile;
  OpenCorrectionCount: OpenCorrectionCount;
  OpeningHours: OpeningHours;
  OpeningHoursInput: OpeningHoursInput;
  OrderBy: OrderBy;
  PatientBankDetails: PatientBankDetails;
  PatientBookingView: PatientBookingView;
  PatientPaymentInstructions: PatientPaymentInstructions;
  PaymentOption: PaymentOption;
  PaymentOptionsInput: PaymentOptionsInput;
  PaymentQrUploadUrl: PaymentQrUploadUrl;
  PhysicalAddress: PhysicalAddress;
  PhysicalAddressInput: PhysicalAddressInput;
  Prefecture: Prefecture;
  ProfessionalLicenseCheck: ProfessionalLicenseCheck;
  Query: Record<PropertyKey, never>;
  Relationship: Relationship;
  RequestBookingSmsCodeInput: RequestBookingSmsCodeInput;
  RequestListingChangeInput: RequestListingChangeInput;
  RequestMyProfileChangeInput: RequestMyProfileChangeInput;
  SaveClinicInterpreterInput: SaveClinicInterpreterInput;
  SetBookingInterpretationInput: SetBookingInterpretationInput;
  SetBookingPlanInput: SetBookingPlanInput;
  SetBookingSmsInput: SetBookingSmsInput;
  SetClinicWeeklyHoursInput: SetClinicWeeklyHoursInput;
  SetListingClaimDocumentInput: SetListingClaimDocumentInput;
  SpecialtyCategoryDefinition: SpecialtyCategoryDefinition;
  SpecialtyDefinition: SpecialtyDefinition;
  String: Scalars['String']['output'];
  Submission: Submission;
  SubmissionSearchFilters: SubmissionSearchFilters;
  SubmitBookingInput: SubmitBookingInput;
  SubmitMyLicenseInput: SubmitMyLicenseInput;
  UpdateBookingAppointmentStatusInput: UpdateBookingAppointmentStatusInput;
  UpdateBookingPaymentSettingsInput: UpdateBookingPaymentSettingsInput;
  UpdateBookingSettingsInput: UpdateBookingSettingsInput;
  UpdateFacilityInput: UpdateFacilityInput;
  UpdateHealthcareProfessionalInput: UpdateHealthcareProfessionalInput;
  UpdateListingClaimInput: UpdateListingClaimInput;
  UpdateManagedListingInput: UpdateManagedListingInput;
  UpdateMyProfessionalProfileInput: UpdateMyProfessionalProfileInput;
  UpdateSubmissionInput: UpdateSubmissionInput;
  UpdateUserInput: UpdateUserInput;
  User: User;
};

export type AuditLogResolvers<ContextType = any, ParentType extends ResolversParentTypes['AuditLog'] = ResolversParentTypes['AuditLog']> = {
  actionType?: Resolver<ResolversTypes['ActionType'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  newValue?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  objectType?: Resolver<ResolversTypes['ObjectType'], ParentType, ContextType>;
  oldValue?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  schemaVersion?: Resolver<ResolversTypes['SchemaVersion'], ParentType, ContextType>;
  updatedBy?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  updatedDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type AvailableCityResolvers<ContextType = any, ParentType extends ResolversParentTypes['AvailableCity'] = ResolversParentTypes['AvailableCity']> = {
  city?: Resolver<ResolversTypes['City'], ParentType, ContextType>;
  facilityCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type AvailablePrefectureResolvers<ContextType = any, ParentType extends ResolversParentTypes['AvailablePrefecture'] = ResolversParentTypes['AvailablePrefecture']> = {
  facilityCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  prefecture?: Resolver<ResolversTypes['Prefecture'], ParentType, ContextType>;
};

export type AvailableSpecialtyResolvers<ContextType = any, ParentType extends ResolversParentTypes['AvailableSpecialty'] = ResolversParentTypes['AvailableSpecialty']> = {
  facilityCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  professionalCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  specialty?: Resolver<ResolversTypes['Specialty'], ParentType, ContextType>;
};

export type BookingAnswerViewResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingAnswerView'] = ResolversParentTypes['BookingAnswerView']> = {
  fieldId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  labelKey?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  value?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type BookingAppointmentResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingAppointment'] = ResolversParentTypes['BookingAppointment']> = {
  bookingSubmissionId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  durationMinutes?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  endsAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  patientName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  practitionerId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  startsAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['BookingAppointmentStatus'], ParentType, ContextType>;
};

export type BookingClinicResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingClinic'] = ResolversParentTypes['BookingClinic']> = {
  branding?: Resolver<Maybe<ResolversTypes['ClinicBranding']>, ParentType, ContextType>;
  clinicName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  clinicSiteSlug?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isAdmin?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  requestedCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  role?: Resolver<Maybe<ResolversTypes['ClinicMemberRole']>, ParentType, ContextType>;
  takesPayment?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type BookingExportColumnResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingExportColumn'] = ResolversParentTypes['BookingExportColumn']> = {
  group?: Resolver<ResolversTypes['BookingExportColumnGroup'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  labelKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  valueLabelKeys?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
};

export type BookingExportFileResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingExportFile'] = ResolversParentTypes['BookingExportFile']> = {
  contentBase64?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  contentType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fileName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  rowCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  truncated?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type BookingFormResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingForm'] = ResolversParentTypes['BookingForm']> = {
  allowedDurations?: Resolver<Array<ResolversTypes['Int']>, ParentType, ContextType>;
  branding?: Resolver<Maybe<ResolversTypes['ClinicBranding']>, ParentType, ContextType>;
  clinicName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  clinicNameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  clinicSiteId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  clinicSiteSlug?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  defaultDuration?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  fields?: Resolver<Array<ResolversTypes['BookingFormField']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  interpreters?: Resolver<Array<ResolversTypes['BookingFormInterpreter']>, ParentType, ContextType>;
  languages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
  offersInterpretation?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  offersSms?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  practitioners?: Resolver<Array<ResolversTypes['BookingPractitioner']>, ParentType, ContextType>;
  themePrimary?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type BookingFormFieldResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingFormField'] = ResolversParentTypes['BookingFormField']> = {
  accept?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  hintKey?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  label?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  labelKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  max?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  maxBytes?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  maxLength?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  min?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  options?: Resolver<Maybe<Array<ResolversTypes['BookingFormFieldOption']>>, ParentType, ContextType>;
  phoneRegion?: Resolver<Maybe<ResolversTypes['BookingPhoneRegion']>, ParentType, ContextType>;
  placeholderKey?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  required?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  sensitivity?: Resolver<ResolversTypes['BookingFieldSensitivity'], ParentType, ContextType>;
  showWhen?: Resolver<Maybe<ResolversTypes['BookingFormFieldCondition']>, ParentType, ContextType>;
  stepKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  type?: Resolver<ResolversTypes['BookingFormFieldType'], ParentType, ContextType>;
};

export type BookingFormFieldConditionResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingFormFieldCondition'] = ResolversParentTypes['BookingFormFieldCondition']> = {
  anyOf?: Resolver<Maybe<Array<ResolversTypes['String']>>, ParentType, ContextType>;
  equals?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  fieldId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type BookingFormFieldOptionResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingFormFieldOption'] = ResolversParentTypes['BookingFormFieldOption']> = {
  label?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  labelKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type BookingFormInterpreterResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingFormInterpreter'] = ResolversParentTypes['BookingFormInterpreter']> = {
  languages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
};

export type BookingFormTypeResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingFormType'] = ResolversParentTypes['BookingFormType']> = {
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  labelKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type BookingPaymentSettingsResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingPaymentSettings'] = ResolversParentTypes['BookingPaymentSettings']> = {
  bankAccountHolder?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  bankAccountNumber?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  bankAccountType?: Resolver<Maybe<ResolversTypes['BookingBankAccountType']>, ParentType, ContextType>;
  bankBranch?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  bankName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  canManage?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  cardMode?: Resolver<ResolversTypes['BookingCardPaymentMode'], ParentType, ContextType>;
  cardUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  feeJpy?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  hasPayPayQr?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  payPayQrPreviewUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type BookingPractitionerResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingPractitioner'] = ResolversParentTypes['BookingPractitioner']> = {
  hasOwnSchedule?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  names?: Resolver<Array<ResolversTypes['LocalizedName']>, ParentType, ContextType>;
  specialties?: Resolver<Array<ResolversTypes['Specialty']>, ParentType, ContextType>;
  spokenLanguages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
};

export type BookingSettingsResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingSettings'] = ResolversParentTypes['BookingSettings']> = {
  allowedDurations?: Resolver<Array<ResolversTypes['Int']>, ParentType, ContextType>;
  canChangeInterpretation?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  canChangeSms?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  clinicLanguages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
  defaultDuration?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  formDefinitionIds?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  offerableFormDefinitionIds?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  offersInterpretation?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  offersSms?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type BookingSmsCodeResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingSmsCode'] = ResolversParentTypes['BookingSmsCode']> = {
  expiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  verificationId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type BookingSubmissionDetailResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingSubmissionDetail'] = ResolversParentTypes['BookingSubmissionDetail']> = {
  answers?: Resolver<Array<ResolversTypes['BookingAnswerView']>, ParentType, ContextType>;
  answersPurgedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  appointmentId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  appointmentStatus?: Resolver<Maybe<ResolversTypes['BookingAppointmentStatus']>, ParentType, ContextType>;
  cancelledBy?: Resolver<Maybe<ResolversTypes['BookingCancelledBy']>, ParentType, ContextType>;
  clinicName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  clinicSiteId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  clinicSiteSlug?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  endsAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  formDefinitionId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  formVersion?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  interpreterLabel?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  locale?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  paymentMethod?: Resolver<Maybe<ResolversTypes['BookingPaymentMethod']>, ParentType, ContextType>;
  practitionerId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  practitionerNames?: Resolver<Array<ResolversTypes['LocalizedName']>, ParentType, ContextType>;
  service?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  smsOptIn?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  spokenLanguages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
  startsAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['BookingSubmissionStatus'], ParentType, ContextType>;
  statusReason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  statusReasonPurgedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  updatedDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uploads?: Resolver<Array<ResolversTypes['BookingUploadView']>, ParentType, ContextType>;
};

export type BookingSubmissionListItemResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingSubmissionListItem'] = ResolversParentTypes['BookingSubmissionListItem']> = {
  appointmentId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  appointmentStatus?: Resolver<Maybe<ResolversTypes['BookingAppointmentStatus']>, ParentType, ContextType>;
  clinicName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  clinicSiteId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  clinicSiteSlug?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  endsAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  formDefinitionId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  formVersion?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  hasIdentityUploads?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  locale?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  patientName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  paymentMethod?: Resolver<Maybe<ResolversTypes['BookingPaymentMethod']>, ParentType, ContextType>;
  startsAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['BookingSubmissionStatus'], ParentType, ContextType>;
  updatedDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type BookingSubmissionResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingSubmissionResult'] = ResolversParentTypes['BookingSubmissionResult']> = {
  appointmentId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  appointmentStatus?: Resolver<Maybe<ResolversTypes['BookingAppointmentStatus']>, ParentType, ContextType>;
  clinicSiteId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  manageToken?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['BookingSubmissionStatus'], ParentType, ContextType>;
};

export type BookingUploadDownloadUrlResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingUploadDownloadUrl'] = ResolversParentTypes['BookingUploadDownloadUrl']> = {
  downloadUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  expiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uploadId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type BookingUploadHeaderResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingUploadHeader'] = ResolversParentTypes['BookingUploadHeader']> = {
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  value?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type BookingUploadUrlResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingUploadUrl'] = ResolversParentTypes['BookingUploadUrl']> = {
  expiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  headers?: Resolver<Array<ResolversTypes['BookingUploadHeader']>, ParentType, ContextType>;
  objectKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uploadId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  uploadUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type BookingUploadViewResolvers<ContextType = any, ParentType extends ResolversParentTypes['BookingUploadView'] = ResolversParentTypes['BookingUploadView']> = {
  byteSize?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  contentType?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fieldId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fileName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  purgedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  retainUntil?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  sensitivity?: Resolver<ResolversTypes['BookingFieldSensitivity'], ParentType, ContextType>;
};

export type CityResolvers<ContextType = any, ParentType extends ResolversParentTypes['City'] = ResolversParentTypes['City']> = {
  googlePlaceId?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  localGovernmentCode?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  prefecture?: Resolver<ResolversTypes['Prefecture'], ParentType, ContextType>;
  slug?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type CitySuggestionResolvers<ContextType = any, ParentType extends ResolversParentTypes['CitySuggestion'] = ResolversParentTypes['CitySuggestion']> = {
  city?: Resolver<Maybe<ResolversTypes['City']>, ParentType, ContextType>;
  label?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  placeId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicAvailabilityClosureResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicAvailabilityClosure'] = ResolversParentTypes['ClinicAvailabilityClosure']> = {
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  endsAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  practitionerId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  reason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  startsAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicAvailabilityWindowResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicAvailabilityWindow'] = ResolversParentTypes['ClinicAvailabilityWindow']> = {
  clinicSiteId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  endsAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  practitionerId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  startsAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicBrandingResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicBranding'] = ResolversParentTypes['ClinicBranding']> = {
  displayName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  logoPath?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  primary?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  wordmark?: Resolver<Maybe<ResolversTypes['ClinicWordmark']>, ParentType, ContextType>;
};

export type ClinicInterpreterResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicInterpreter'] = ResolversParentTypes['ClinicInterpreter']> = {
  capacity?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  hours?: Resolver<Array<ResolversTypes['ClinicInterpreterHours']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  label?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  languages?: Resolver<Maybe<Array<ResolversTypes['Locale']>>, ParentType, ContextType>;
};

export type ClinicInterpreterHoursResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicInterpreterHours'] = ResolversParentTypes['ClinicInterpreterHours']> = {
  endMinute?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  startMinute?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  weekday?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type ClinicMemberResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicMember'] = ResolversParentTypes['ClinicMember']> = {
  claimed?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  email?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  role?: Resolver<ResolversTypes['ClinicMemberRole'], ParentType, ContextType>;
};

export type ClinicMembershipResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicMembership'] = ResolversParentTypes['ClinicMembership']> = {
  clinicSiteId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  role?: Resolver<ResolversTypes['ClinicMembershipRole'], ParentType, ContextType>;
  userId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type ClinicSiteResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSite'] = ResolversParentTypes['ClinicSite']> = {
  doctors?: Resolver<Array<ResolversTypes['ClinicSiteDoctor']>, ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  heroPath?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  languages?: Resolver<Array<ResolversTypes['ClinicSiteLanguage']>, ParentType, ContextType>;
  locales?: Resolver<Array<ResolversTypes['ClinicSiteLocale']>, ParentType, ContextType>;
  shareImagePath?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  slug?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ClinicSiteStatus'], ParentType, ContextType>;
  theme?: Resolver<ResolversTypes['ClinicSiteTheme'], ParentType, ContextType>;
};

export type ClinicSiteCaseResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteCase'] = ResolversParentTypes['ClinicSiteCase']> = {
  detail?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicSiteDoctorResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteDoctor'] = ResolversParentTypes['ClinicSiteDoctor']> = {
  hpId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  imagePath?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  objectPosition?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicSiteDoctorCopyResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteDoctorCopy'] = ResolversParentTypes['ClinicSiteDoctorCopy']> = {
  alt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  paragraphs?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  role?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  tag?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicSiteLanguageResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteLanguage'] = ResolversParentTypes['ClinicSiteLanguage']> = {
  bcp47?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  native?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicSiteLocaleResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteLocale'] = ResolversParentTypes['ClinicSiteLocale']> = {
  about?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  aboutEyebrow?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  aboutTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  badgeDetail?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  badgeTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  book?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  bookEyebrow?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  bookLead?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  bookNote?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  bookTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  cases?: Resolver<Array<ResolversTypes['ClinicSiteCase']>, ParentType, ContextType>;
  casesEyebrow?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  casesLead?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  casesTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  ctaButton?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  ctaLead?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  ctaTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  description?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  doctorCopy?: Resolver<Array<ResolversTypes['ClinicSiteDoctorCopy']>, ParentType, ContextType>;
  doctorsEyebrow?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  doctorsTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  emergency?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  fees?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  feesEyebrow?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  feesLead?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  feesLink?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  feesTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  flowEyebrow?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  flowTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  heroAlt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  heroBadge?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  heroLead?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  heroNote?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  heroTitleBefore?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  heroTitleHighlight?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  highlights?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  includedLabel?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  locale?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  navCases?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  navDoctors?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  navFees?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  navFlow?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  noticeEyebrow?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  noticeLead?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  noticeTitle?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  notices?: Resolver<Array<ResolversTypes['ClinicSiteNotice']>, ParentType, ContextType>;
  plans?: Resolver<Array<ResolversTypes['ClinicSitePlan']>, ParentType, ContextType>;
  rangeLabel?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  referralNote?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  sectionNavLabel?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  seeFees?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  steps?: Resolver<Array<ResolversTypes['ClinicSiteStep']>, ParentType, ContextType>;
};

export type ClinicSiteNoticeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteNotice'] = ResolversParentTypes['ClinicSiteNotice']> = {
  detail?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  feesLink?: Resolver<Maybe<ResolversTypes['Boolean']>, ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicSitePlanResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSitePlan'] = ResolversParentTypes['ClinicSitePlan']> = {
  amount?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  note?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicSiteStepResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteStep'] = ResolversParentTypes['ClinicSiteStep']> = {
  detail?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ClinicSiteSummaryResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteSummary'] = ResolversParentTypes['ClinicSiteSummary']> = {
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  localeCodes?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  shareImagePath?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  slug?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ClinicSiteStatus'], ParentType, ContextType>;
};

export type ClinicSiteThemeResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicSiteTheme'] = ResolversParentTypes['ClinicSiteTheme']> = {
  primary?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type ClinicWeeklyHoursResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicWeeklyHours'] = ResolversParentTypes['ClinicWeeklyHours']> = {
  endMinute?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  practitionerId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  repeat?: Resolver<ResolversTypes['HoursRepeat'], ParentType, ContextType>;
  startMinute?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  weekday?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type ClinicWordmarkResolvers<ContextType = any, ParentType extends ResolversParentTypes['ClinicWordmark'] = ResolversParentTypes['ClinicWordmark']> = {
  en?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  ja?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type ContactResolvers<ContextType = any, ParentType extends ResolversParentTypes['Contact'] = ResolversParentTypes['Contact']> = {
  address?: Resolver<Maybe<ResolversTypes['PhysicalAddress']>, ParentType, ContextType>;
  email?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  googleMapsUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  phone?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  website?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type CurrentUserAccessResolvers<ContextType = any, ParentType extends ResolversParentTypes['CurrentUserAccess'] = ResolversParentTypes['CurrentUserAccess']> = {
  effectiveScopes?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  jwtScopes?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
  roles?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType>;
};

export type DeleteResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['DeleteResult'] = ResolversParentTypes['DeleteResult']> = {
  isSuccessful?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type FacilityResolvers<ContextType = any, ParentType extends ResolversParentTypes['Facility'] = ResolversParentTypes['Facility']> = {
  additionalInfoEn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  additionalInfoJa?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  archivedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  archivedReason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  bookingEnabled?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  careServices?: Resolver<Array<ResolversTypes['CareService']>, ParentType, ContextType>;
  city?: Resolver<Maybe<ResolversTypes['City']>, ParentType, ContextType>;
  cityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  contact?: Resolver<ResolversTypes['Contact'], ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  googlePlaceId?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  healthcareProfessionalIds?: Resolver<Array<ResolversTypes['ID']>, ParentType, ContextType>;
  hiddenAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  hiddenReason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  japaneseInsurance?: Resolver<Maybe<ResolversTypes['JapaneseInsurance']>, ParentType, ContextType>;
  japaneseInsuranceSource?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  mapLatitude?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  mapLongitude?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  online?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  openingHours?: Resolver<Array<ResolversTypes['OpeningHours']>, ParentType, ContextType>;
  paymentOptions?: Resolver<Maybe<Array<ResolversTypes['PaymentOption']>>, ParentType, ContextType>;
  source?: Resolver<Maybe<ResolversTypes['FacilitySource']>, ParentType, ContextType>;
  supportedLanguages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
  updatedDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  verificationStatus?: Resolver<ResolversTypes['FacilityVerificationStatus'], ParentType, ContextType>;
};

export type FacilityCorrectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['FacilityCorrection'] = ResolversParentTypes['FacilityCorrection']> = {
  changes?: Resolver<ResolversTypes['FacilityCorrectionChanges'], ParentType, ContextType>;
  duplicateListingUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  reasons?: Resolver<Array<ResolversTypes['FacilityCorrectionReason']>, ParentType, ContextType>;
  reporterRelation?: Resolver<Maybe<ResolversTypes['CorrectionReporterRelation']>, ParentType, ContextType>;
};

export type FacilityCorrectionChangesResolvers<ContextType = any, ParentType extends ResolversParentTypes['FacilityCorrectionChanges'] = ResolversParentTypes['FacilityCorrectionChanges']> = {
  address?: Resolver<Maybe<ResolversTypes['PhysicalAddress']>, ParentType, ContextType>;
  cityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  paymentOptions?: Resolver<Maybe<Array<ResolversTypes['PaymentOption']>>, ParentType, ContextType>;
  phone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  supportedLanguages?: Resolver<Maybe<Array<ResolversTypes['Locale']>>, ParentType, ContextType>;
  website?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type FacilityCorrectionResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['FacilityCorrectionResult'] = ResolversParentTypes['FacilityCorrectionResult']> = {
  isSuccessful?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type FacilityPlaceCandidateResolvers<ContextType = any, ParentType extends ResolversParentTypes['FacilityPlaceCandidate'] = ResolversParentTypes['FacilityPlaceCandidate']> = {
  address?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  category?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  confidence?: Resolver<ResolversTypes['PlaceMatchConfidence'], ParentType, ContextType>;
  name?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  placeId?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type FacilitySubmissionResolvers<ContextType = any, ParentType extends ResolversParentTypes['FacilitySubmission'] = ResolversParentTypes['FacilitySubmission']> = {
  cityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  contact?: Resolver<Maybe<ResolversTypes['Contact']>, ParentType, ContextType>;
  healthcareProfessionalIds?: Resolver<Array<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  mapLatitude?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  mapLongitude?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  nameEn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  nameJa?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  online?: Resolver<Maybe<ResolversTypes['Boolean']>, ParentType, ContextType>;
};

export type HealthcareProfessionalResolvers<ContextType = any, ParentType extends ResolversParentTypes['HealthcareProfessional'] = ResolversParentTypes['HealthcareProfessional']> = {
  additionalCredentials?: Resolver<Array<ResolversTypes['Degree']>, ParentType, ContextType>;
  additionalInfoForPatients?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  archivedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  archivedReason?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  degrees?: Resolver<Array<ResolversTypes['Degree']>, ParentType, ContextType>;
  facilityIds?: Resolver<Array<ResolversTypes['ID']>, ParentType, ContextType>;
  gender?: Resolver<ResolversTypes['Gender'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  licenseRecommendation?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  licenseReview?: Resolver<Maybe<ResolversTypes['LicenseReviewStatus']>, ParentType, ContextType>;
  nameReview?: Resolver<Maybe<ResolversTypes['NameReviewStatus']>, ParentType, ContextType>;
  names?: Resolver<Array<ResolversTypes['LocalizedName']>, ParentType, ContextType>;
  primaryLicense?: Resolver<Maybe<ResolversTypes['Degree']>, ParentType, ContextType>;
  specialties?: Resolver<Array<ResolversTypes['Specialty']>, ParentType, ContextType>;
  spokenLanguages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
  updatedDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type HealthcareProfessionalSubmissionResolvers<ContextType = any, ParentType extends ResolversParentTypes['HealthcareProfessionalSubmission'] = ResolversParentTypes['HealthcareProfessionalSubmission']> = {
  additionalInfoForPatients?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  degrees?: Resolver<Maybe<Array<ResolversTypes['Degree']>>, ParentType, ContextType>;
  facilityIds?: Resolver<Array<ResolversTypes['ID']>, ParentType, ContextType>;
  gender?: Resolver<Maybe<ResolversTypes['Gender']>, ParentType, ContextType>;
  id?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  names?: Resolver<Array<ResolversTypes['LocalizedName']>, ParentType, ContextType>;
  specialties?: Resolver<Maybe<Array<ResolversTypes['Specialty']>>, ParentType, ContextType>;
  spokenLanguages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
};

export type HoursRepeatResolvers<ContextType = any, ParentType extends ResolversParentTypes['HoursRepeat'] = ResolversParentTypes['HoursRepeat']> = {
  anchorDate?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  endsOn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  intervalWeeks?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  recurrence?: Resolver<ResolversTypes['HoursRecurrence'], ParentType, ContextType>;
  startsOn?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  weekOfMonth?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
};

export type LanguageDefinitionResolvers<ContextType = any, ParentType extends ResolversParentTypes['LanguageDefinition'] = ResolversParentTypes['LanguageDefinition']> = {
  code?: Resolver<ResolversTypes['Locale'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameNative?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  published?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
};

export type ListingChangeRequestResolvers<ContextType = any, ParentType extends ResolversParentTypes['ListingChangeRequest'] = ResolversParentTypes['ListingChangeRequest']> = {
  changes?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  decidedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  decisionNote?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  professionalId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ListingChangeRequestStatus'], ParentType, ContextType>;
};

export type ListingClaimResolvers<ContextType = any, ParentType extends ResolversParentTypes['ListingClaim'] = ResolversParentTypes['ListingClaim']> = {
  attested?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  claimantName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  claimantTitle?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  contactCodeAttemptsLeft?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  contactVerified?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  decidedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  decisionNote?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  documentKind?: Resolver<Maybe<ResolversTypes['ListingClaimDocumentKind']>, ParentType, ContextType>;
  emailDomainMatched?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  facilityNameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  facilityNameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  facilityPhone?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  hasDocument?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  status?: Resolver<ResolversTypes['ListingClaimStatus'], ParentType, ContextType>;
  submittedAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type ListingClaimDocumentUploadUrlResolvers<ContextType = any, ParentType extends ResolversParentTypes['ListingClaimDocumentUploadUrl'] = ResolversParentTypes['ListingClaimDocumentUploadUrl']> = {
  expiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  headers?: Resolver<Array<ResolversTypes['BookingUploadHeader']>, ParentType, ContextType>;
  objectKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uploadUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ListingClaimReviewResolvers<ContextType = any, ParentType extends ResolversParentTypes['ListingClaimReview'] = ResolversParentTypes['ListingClaimReview']> = {
  callCodeActive?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  claim?: Resolver<ResolversTypes['ListingClaim'], ParentType, ContextType>;
  email?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  facilityWebsite?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type LocalizedNameResolvers<ContextType = any, ParentType extends ResolversParentTypes['LocalizedName'] = ResolversParentTypes['LocalizedName']> = {
  firstName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  lastName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  locale?: Resolver<ResolversTypes['Locale'], ParentType, ContextType>;
  middleName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type ManagedListingResolvers<ContextType = any, ParentType extends ResolversParentTypes['ManagedListing'] = ResolversParentTypes['ManagedListing']> = {
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  hasBookingPlan?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  pendingChange?: Resolver<Maybe<ResolversTypes['ListingChangeRequest']>, ParentType, ContextType>;
  professionals?: Resolver<Array<ResolversTypes['ManagedProfessional']>, ParentType, ContextType>;
  role?: Resolver<ResolversTypes['ClinicMemberRole'], ParentType, ContextType>;
};

export type ManagedProfessionalResolvers<ContextType = any, ParentType extends ResolversParentTypes['ManagedProfessional'] = ResolversParentTypes['ManagedProfessional']> = {
  claimed?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  invitedByAnotherClinic?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  invitedEmail?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  licenseStatus?: Resolver<ResolversTypes['ProfessionalLicenseStatus'], ParentType, ContextType>;
  names?: Resolver<Array<ResolversTypes['LocalizedName']>, ParentType, ContextType>;
  professionalId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type MapsPlacePreviewResolvers<ContextType = any, ParentType extends ResolversParentTypes['MapsPlacePreview'] = ResolversParentTypes['MapsPlacePreview']> = {
  address?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  category?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  city?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  latitude?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  longitude?: Resolver<Maybe<ResolversTypes['Float']>, ParentType, ContextType>;
  name?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  placeId?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  postalCode?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  prefecture?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  street?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type MutationResolvers<ContextType = any, ParentType extends ResolversParentTypes['Mutation'] = ResolversParentTypes['Mutation']> = {
  archiveFacility?: Resolver<ResolversTypes['Facility'], ParentType, ContextType, RequireFields<MutationArchiveFacilityArgs, 'id' | 'reason'>>;
  archiveHealthcareProfessional?: Resolver<ResolversTypes['HealthcareProfessional'], ParentType, ContextType, RequireFields<MutationArchiveHealthcareProfessionalArgs, 'id' | 'reason'>>;
  bookingUploadDownloadUrl?: Resolver<ResolversTypes['BookingUploadDownloadUrl'], ParentType, ContextType, RequireFields<MutationBookingUploadDownloadUrlArgs, 'uploadId'>>;
  cancelBookingByToken?: Resolver<ResolversTypes['PatientBookingView'], ParentType, ContextType, RequireFields<MutationCancelBookingByTokenArgs, 'input'>>;
  confirmFacilityPlaceId?: Resolver<ResolversTypes['Facility'], ParentType, ContextType, RequireFields<MutationConfirmFacilityPlaceIdArgs, 'facilityId' | 'placeId'>>;
  confirmListingClaimContactCode?: Resolver<ResolversTypes['ListingClaim'], ParentType, ContextType, RequireFields<MutationConfirmListingClaimContactCodeArgs, 'claimId' | 'code'>>;
  createBookingUploadUrl?: Resolver<ResolversTypes['BookingUploadUrl'], ParentType, ContextType, RequireFields<MutationCreateBookingUploadUrlArgs, 'input'>>;
  createClinicAvailabilityClosure?: Resolver<ResolversTypes['ClinicAvailabilityClosure'], ParentType, ContextType, RequireFields<MutationCreateClinicAvailabilityClosureArgs, 'input'>>;
  createClinicAvailabilityWindow?: Resolver<ResolversTypes['ClinicAvailabilityWindow'], ParentType, ContextType, RequireFields<MutationCreateClinicAvailabilityWindowArgs, 'input'>>;
  createFacility?: Resolver<ResolversTypes['Facility'], ParentType, ContextType, RequireFields<MutationCreateFacilityArgs, 'input'>>;
  createHealthcareProfessional?: Resolver<ResolversTypes['HealthcareProfessional'], ParentType, ContextType, RequireFields<MutationCreateHealthcareProfessionalArgs, 'input'>>;
  createListingClaimDocumentUploadUrl?: Resolver<ResolversTypes['ListingClaimDocumentUploadUrl'], ParentType, ContextType, RequireFields<MutationCreateListingClaimDocumentUploadUrlArgs, 'input'>>;
  createPaymentQrUploadUrl?: Resolver<ResolversTypes['PaymentQrUploadUrl'], ParentType, ContextType, RequireFields<MutationCreatePaymentQrUploadUrlArgs, 'input'>>;
  createSubmission?: Resolver<ResolversTypes['Submission'], ParentType, ContextType, RequireFields<MutationCreateSubmissionArgs, 'input'>>;
  createUser?: Resolver<ResolversTypes['User'], ParentType, ContextType, RequireFields<MutationCreateUserArgs, 'input'>>;
  decideListingChangeRequest?: Resolver<ResolversTypes['ListingChangeRequest'], ParentType, ContextType, RequireFields<MutationDecideListingChangeRequestArgs, 'input'>>;
  decideListingClaim?: Resolver<ResolversTypes['ListingClaimReview'], ParentType, ContextType, RequireFields<MutationDecideListingClaimArgs, 'input'>>;
  decideProfessionalLicense?: Resolver<ResolversTypes['ProfessionalLicenseCheck'], ParentType, ContextType, RequireFields<MutationDecideProfessionalLicenseArgs, 'input'>>;
  deleteClinicAvailabilityClosure?: Resolver<ResolversTypes['DeleteResult'], ParentType, ContextType, RequireFields<MutationDeleteClinicAvailabilityClosureArgs, 'id'>>;
  deleteClinicAvailabilityWindow?: Resolver<ResolversTypes['DeleteResult'], ParentType, ContextType, RequireFields<MutationDeleteClinicAvailabilityWindowArgs, 'id'>>;
  deleteClinicInterpreter?: Resolver<ResolversTypes['DeleteResult'], ParentType, ContextType, RequireFields<MutationDeleteClinicInterpreterArgs, 'id'>>;
  deleteHealthcareProfessional?: Resolver<ResolversTypes['DeleteResult'], ParentType, ContextType, RequireFields<MutationDeleteHealthcareProfessionalArgs, 'id'>>;
  deleteSubmission?: Resolver<ResolversTypes['DeleteResult'], ParentType, ContextType, RequireFields<MutationDeleteSubmissionArgs, 'id'>>;
  hideFacility?: Resolver<ResolversTypes['Facility'], ParentType, ContextType, RequireFields<MutationHideFacilityArgs, 'id' | 'reason'>>;
  inviteClinicMember?: Resolver<ResolversTypes['ClinicMember'], ParentType, ContextType, RequireFields<MutationInviteClinicMemberArgs, 'input'>>;
  inviteProfessional?: Resolver<ResolversTypes['ManagedProfessional'], ParentType, ContextType, RequireFields<MutationInviteProfessionalArgs, 'input'>>;
  recordCityPlaceId?: Resolver<ResolversTypes['City'], ParentType, ContextType, RequireFields<MutationRecordCityPlaceIdArgs, 'cityId' | 'placeId'>>;
  removeClinicMember?: Resolver<ResolversTypes['DeleteResult'], ParentType, ContextType, RequireFields<MutationRemoveClinicMemberArgs, 'id'>>;
  requestBookingSmsCode?: Resolver<ResolversTypes['BookingSmsCode'], ParentType, ContextType, RequireFields<MutationRequestBookingSmsCodeArgs, 'input'>>;
  requestListingChange?: Resolver<ResolversTypes['ListingChangeRequest'], ParentType, ContextType, RequireFields<MutationRequestListingChangeArgs, 'input'>>;
  requestMyProfileChange?: Resolver<ResolversTypes['ListingChangeRequest'], ParentType, ContextType, RequireFields<MutationRequestMyProfileChangeArgs, 'input'>>;
  saveClinicInterpreter?: Resolver<ResolversTypes['ClinicInterpreter'], ParentType, ContextType, RequireFields<MutationSaveClinicInterpreterArgs, 'input'>>;
  setBookingInterpretation?: Resolver<ResolversTypes['BookingSettings'], ParentType, ContextType, RequireFields<MutationSetBookingInterpretationArgs, 'input'>>;
  setBookingPlan?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationSetBookingPlanArgs, 'input'>>;
  setBookingSms?: Resolver<ResolversTypes['BookingSettings'], ParentType, ContextType, RequireFields<MutationSetBookingSmsArgs, 'input'>>;
  setClinicWeeklyHours?: Resolver<Array<ResolversTypes['ClinicWeeklyHours']>, ParentType, ContextType, RequireFields<MutationSetClinicWeeklyHoursArgs, 'input'>>;
  setListingClaimDocument?: Resolver<ResolversTypes['ListingClaim'], ParentType, ContextType, RequireFields<MutationSetListingClaimDocumentArgs, 'input'>>;
  startListingClaim?: Resolver<ResolversTypes['ListingClaim'], ParentType, ContextType, RequireFields<MutationStartListingClaimArgs, 'facilityId'>>;
  startListingClaimCall?: Resolver<ResolversTypes['String'], ParentType, ContextType, RequireFields<MutationStartListingClaimCallArgs, 'claimId'>>;
  submitBooking?: Resolver<ResolversTypes['BookingSubmissionResult'], ParentType, ContextType, RequireFields<MutationSubmitBookingArgs, 'input'>>;
  submitFacilityCorrection?: Resolver<ResolversTypes['FacilityCorrectionResult'], ParentType, ContextType, RequireFields<MutationSubmitFacilityCorrectionArgs, 'input'>>;
  submitListingClaim?: Resolver<ResolversTypes['ListingClaim'], ParentType, ContextType, RequireFields<MutationSubmitListingClaimArgs, 'claimId'>>;
  submitMyLicense?: Resolver<ResolversTypes['MyProfessionalProfile'], ParentType, ContextType, RequireFields<MutationSubmitMyLicenseArgs, 'input'>>;
  unarchiveFacility?: Resolver<ResolversTypes['Facility'], ParentType, ContextType, RequireFields<MutationUnarchiveFacilityArgs, 'id'>>;
  unarchiveHealthcareProfessional?: Resolver<ResolversTypes['HealthcareProfessional'], ParentType, ContextType, RequireFields<MutationUnarchiveHealthcareProfessionalArgs, 'id'>>;
  unhideFacility?: Resolver<ResolversTypes['Facility'], ParentType, ContextType, RequireFields<MutationUnhideFacilityArgs, 'id'>>;
  updateBookingAppointmentStatus?: Resolver<ResolversTypes['BookingAppointment'], ParentType, ContextType, RequireFields<MutationUpdateBookingAppointmentStatusArgs, 'input'>>;
  updateBookingPaymentSettings?: Resolver<ResolversTypes['BookingPaymentSettings'], ParentType, ContextType, RequireFields<MutationUpdateBookingPaymentSettingsArgs, 'input'>>;
  updateBookingSettings?: Resolver<ResolversTypes['BookingSettings'], ParentType, ContextType, RequireFields<MutationUpdateBookingSettingsArgs, 'input'>>;
  updateFacility?: Resolver<ResolversTypes['Facility'], ParentType, ContextType, RequireFields<MutationUpdateFacilityArgs, 'id' | 'input'>>;
  updateHealthcareProfessional?: Resolver<ResolversTypes['HealthcareProfessional'], ParentType, ContextType, RequireFields<MutationUpdateHealthcareProfessionalArgs, 'id' | 'input'>>;
  updateListingClaim?: Resolver<ResolversTypes['ListingClaim'], ParentType, ContextType, RequireFields<MutationUpdateListingClaimArgs, 'input'>>;
  updateManagedListing?: Resolver<ResolversTypes['ManagedListing'], ParentType, ContextType, RequireFields<MutationUpdateManagedListingArgs, 'input'>>;
  updateMyProfessionalProfile?: Resolver<ResolversTypes['MyProfessionalProfile'], ParentType, ContextType, RequireFields<MutationUpdateMyProfessionalProfileArgs, 'input'>>;
  updateSubmission?: Resolver<ResolversTypes['Submission'], ParentType, ContextType, RequireFields<MutationUpdateSubmissionArgs, 'id' | 'input'>>;
  updateUser?: Resolver<ResolversTypes['User'], ParentType, ContextType, RequireFields<MutationUpdateUserArgs, 'id' | 'input'>>;
  withdrawListingChangeRequest?: Resolver<ResolversTypes['ListingChangeRequest'], ParentType, ContextType, RequireFields<MutationWithdrawListingChangeRequestArgs, 'requestId'>>;
  withdrawListingClaim?: Resolver<ResolversTypes['ListingClaim'], ParentType, ContextType, RequireFields<MutationWithdrawListingClaimArgs, 'claimId'>>;
};

export type MyProfessionalProfileResolvers<ContextType = any, ParentType extends ResolversParentTypes['MyProfessionalProfile'] = ResolversParentTypes['MyProfessionalProfile']> = {
  licenseDecisionNote?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  licenseStatus?: Resolver<ResolversTypes['ProfessionalLicenseStatus'], ParentType, ContextType>;
  pendingChange?: Resolver<Maybe<ResolversTypes['ListingChangeRequest']>, ParentType, ContextType>;
  professionalId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type OpenCorrectionCountResolvers<ContextType = any, ParentType extends ResolversParentTypes['OpenCorrectionCount'] = ResolversParentTypes['OpenCorrectionCount']> = {
  count?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  facilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
};

export type OpeningHoursResolvers<ContextType = any, ParentType extends ResolversParentTypes['OpeningHours'] = ResolversParentTypes['OpeningHours']> = {
  closes?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  day?: Resolver<ResolversTypes['OpeningDay'], ParentType, ContextType>;
  opens?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type PatientBankDetailsResolvers<ContextType = any, ParentType extends ResolversParentTypes['PatientBankDetails'] = ResolversParentTypes['PatientBankDetails']> = {
  accountHolder?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  accountNumber?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  accountType?: Resolver<ResolversTypes['BookingBankAccountType'], ParentType, ContextType>;
  bankBranch?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  bankName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type PatientBookingViewResolvers<ContextType = any, ParentType extends ResolversParentTypes['PatientBookingView'] = ResolversParentTypes['PatientBookingView']> = {
  branding?: Resolver<Maybe<ResolversTypes['ClinicBranding']>, ParentType, ContextType>;
  canCancel?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  clinicId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  clinicName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  clinicNameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  endsAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  payment?: Resolver<Maybe<ResolversTypes['PatientPaymentInstructions']>, ParentType, ContextType>;
  startsAt?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  status?: Resolver<Maybe<ResolversTypes['BookingAppointmentStatus']>, ParentType, ContextType>;
};

export type PatientPaymentInstructionsResolvers<ContextType = any, ParentType extends ResolversParentTypes['PatientPaymentInstructions'] = ResolversParentTypes['PatientPaymentInstructions']> = {
  bank?: Resolver<Maybe<ResolversTypes['PatientBankDetails']>, ParentType, ContextType>;
  cardSentByStaff?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  cardUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  feeJpy?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  method?: Resolver<Maybe<ResolversTypes['BookingPaymentMethod']>, ParentType, ContextType>;
  payPayQrDataUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type PaymentOptionResolvers<ContextType = any, ParentType extends ResolversParentTypes['PaymentOption'] = ResolversParentTypes['PaymentOption']> = {
  paymentBrands?: Resolver<Maybe<Array<ResolversTypes['String']>>, ParentType, ContextType>;
  paymentType?: Resolver<ResolversTypes['PaymentType'], ParentType, ContextType>;
};

export type PaymentQrUploadUrlResolvers<ContextType = any, ParentType extends ResolversParentTypes['PaymentQrUploadUrl'] = ResolversParentTypes['PaymentQrUploadUrl']> = {
  expiresAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  headers?: Resolver<Array<ResolversTypes['BookingUploadHeader']>, ParentType, ContextType>;
  objectKey?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  uploadUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type PhysicalAddressResolvers<ContextType = any, ParentType extends ResolversParentTypes['PhysicalAddress'] = ResolversParentTypes['PhysicalAddress']> = {
  addressLine1En?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  addressLine1Ja?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  addressLine2En?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  addressLine2Ja?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  cityEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  cityJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  postalCode?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  prefectureEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  prefectureJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type PrefectureResolvers<ContextType = any, ParentType extends ResolversParentTypes['Prefecture'] = ResolversParentTypes['Prefecture']> = {
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  slug?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ProfessionalLicenseCheckResolvers<ContextType = any, ParentType extends ResolversParentTypes['ProfessionalLicenseCheck'] = ResolversParentTypes['ProfessionalLicenseCheck']> = {
  accountId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  invitedByFacilityId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  names?: Resolver<Array<ResolversTypes['LocalizedName']>, ParentType, ContextType>;
  professionalId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  registrationNumber?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  registrationYear?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  submittedAt?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type QueryResolvers<ContextType = any, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = {
  auditLog?: Resolver<Maybe<ResolversTypes['AuditLog']>, ParentType, ContextType, Partial<QueryAuditLogArgs>>;
  availableBookingStarts?: Resolver<Array<ResolversTypes['String']>, ParentType, ContextType, RequireFields<QueryAvailableBookingStartsArgs, 'clinicSiteId' | 'from' | 'to'>>;
  availableCities?: Resolver<Array<ResolversTypes['AvailableCity']>, ParentType, ContextType, Partial<QueryAvailableCitiesArgs>>;
  availablePrefectures?: Resolver<Array<ResolversTypes['AvailablePrefecture']>, ParentType, ContextType>;
  availableSpecialties?: Resolver<Array<ResolversTypes['AvailableSpecialty']>, ParentType, ContextType, Partial<QueryAvailableSpecialtiesArgs>>;
  bookingAvailable?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  bookingClinic?: Resolver<Maybe<ResolversTypes['BookingClinic']>, ParentType, ContextType, RequireFields<QueryBookingClinicArgs, 'facilityId'>>;
  bookingClinics?: Resolver<Array<ResolversTypes['BookingClinic']>, ParentType, ContextType>;
  bookingExportColumns?: Resolver<Array<ResolversTypes['BookingExportColumn']>, ParentType, ContextType, RequireFields<QueryBookingExportColumnsArgs, 'facilityId'>>;
  bookingForm?: Resolver<Maybe<ResolversTypes['BookingForm']>, ParentType, ContextType, RequireFields<QueryBookingFormArgs, 'clinicSiteId'>>;
  bookingFormTypes?: Resolver<Array<ResolversTypes['BookingFormType']>, ParentType, ContextType>;
  bookingPaymentSettings?: Resolver<Maybe<ResolversTypes['BookingPaymentSettings']>, ParentType, ContextType, RequireFields<QueryBookingPaymentSettingsArgs, 'facilityId'>>;
  bookingSettings?: Resolver<Maybe<ResolversTypes['BookingSettings']>, ParentType, ContextType, RequireFields<QueryBookingSettingsArgs, 'facilityId'>>;
  bookingSubmission?: Resolver<Maybe<ResolversTypes['BookingSubmissionDetail']>, ParentType, ContextType, RequireFields<QueryBookingSubmissionArgs, 'id'>>;
  bookingSubmissions?: Resolver<Array<ResolversTypes['BookingSubmissionListItem']>, ParentType, ContextType, RequireFields<QueryBookingSubmissionsArgs, 'filters'>>;
  bookingSubmissionsExport?: Resolver<ResolversTypes['BookingExportFile'], ParentType, ContextType, RequireFields<QueryBookingSubmissionsExportArgs, 'input'>>;
  bookingSubmissionsTotalCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType, RequireFields<QueryBookingSubmissionsTotalCountArgs, 'filters'>>;
  cities?: Resolver<Array<ResolversTypes['City']>, ParentType, ContextType, Partial<QueryCitiesArgs>>;
  cityFacilities?: Resolver<Array<ResolversTypes['Facility']>, ParentType, ContextType, RequireFields<QueryCityFacilitiesArgs, 'citySlug' | 'prefecture'>>;
  clinicAppointments?: Resolver<Array<ResolversTypes['BookingAppointment']>, ParentType, ContextType, RequireFields<QueryClinicAppointmentsArgs, 'clinicId' | 'from' | 'to'>>;
  clinicAvailabilityClosures?: Resolver<Array<ResolversTypes['ClinicAvailabilityClosure']>, ParentType, ContextType, RequireFields<QueryClinicAvailabilityClosuresArgs, 'clinicId' | 'from' | 'to'>>;
  clinicAvailabilityWindows?: Resolver<Array<ResolversTypes['ClinicAvailabilityWindow']>, ParentType, ContextType, RequireFields<QueryClinicAvailabilityWindowsArgs, 'clinicSiteId' | 'from' | 'to'>>;
  clinicInterpreters?: Resolver<Array<ResolversTypes['ClinicInterpreter']>, ParentType, ContextType, RequireFields<QueryClinicInterpretersArgs, 'facilityId'>>;
  clinicMembers?: Resolver<Array<ResolversTypes['ClinicMember']>, ParentType, ContextType, RequireFields<QueryClinicMembersArgs, 'facilityId'>>;
  clinicPractitioners?: Resolver<Array<ResolversTypes['BookingPractitioner']>, ParentType, ContextType, RequireFields<QueryClinicPractitionersArgs, 'clinicId'>>;
  clinicSite?: Resolver<Maybe<ResolversTypes['ClinicSite']>, ParentType, ContextType, RequireFields<QueryClinicSiteArgs, 'slug'>>;
  clinicSites?: Resolver<Array<ResolversTypes['ClinicSiteSummary']>, ParentType, ContextType>;
  clinicWeeklyHours?: Resolver<Array<ResolversTypes['ClinicWeeklyHours']>, ParentType, ContextType, RequireFields<QueryClinicWeeklyHoursArgs, 'clinicId'>>;
  currentUserAccess?: Resolver<ResolversTypes['CurrentUserAccess'], ParentType, ContextType>;
  facilities?: Resolver<Array<ResolversTypes['Facility']>, ParentType, ContextType, RequireFields<QueryFacilitiesArgs, 'filters'>>;
  facilitiesTotalCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType, RequireFields<QueryFacilitiesTotalCountArgs, 'filters'>>;
  facility?: Resolver<Maybe<ResolversTypes['Facility']>, ParentType, ContextType, RequireFields<QueryFacilityArgs, 'id'>>;
  facilityByGooglePlaceId?: Resolver<Maybe<ResolversTypes['Facility']>, ParentType, ContextType, RequireFields<QueryFacilityByGooglePlaceIdArgs, 'placeId'>>;
  facilityMatchingMapsUrl?: Resolver<Maybe<ResolversTypes['Facility']>, ParentType, ContextType, RequireFields<QueryFacilityMatchingMapsUrlArgs, 'url'>>;
  healthcareProfessional?: Resolver<Maybe<ResolversTypes['HealthcareProfessional']>, ParentType, ContextType, RequireFields<QueryHealthcareProfessionalArgs, 'id'>>;
  healthcareProfessionals?: Resolver<Array<ResolversTypes['HealthcareProfessional']>, ParentType, ContextType, RequireFields<QueryHealthcareProfessionalsArgs, 'filters'>>;
  healthcareProfessionalsTotalCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType, RequireFields<QueryHealthcareProfessionalsTotalCountArgs, 'filters'>>;
  languages?: Resolver<Array<ResolversTypes['LanguageDefinition']>, ParentType, ContextType, RequireFields<QueryLanguagesArgs, 'publishedOnly'>>;
  listingChangeRequests?: Resolver<Array<ResolversTypes['ListingChangeRequest']>, ParentType, ContextType, RequireFields<QueryListingChangeRequestsArgs, 'status'>>;
  listingClaimDocumentUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType, RequireFields<QueryListingClaimDocumentUrlArgs, 'claimId'>>;
  listingClaimReview?: Resolver<Maybe<ResolversTypes['ListingClaimReview']>, ParentType, ContextType, RequireFields<QueryListingClaimReviewArgs, 'claimId'>>;
  listingClaims?: Resolver<Array<ResolversTypes['ListingClaimReview']>, ParentType, ContextType, RequireFields<QueryListingClaimsArgs, 'status'>>;
  managedListing?: Resolver<Maybe<ResolversTypes['ManagedListing']>, ParentType, ContextType, RequireFields<QueryManagedListingArgs, 'facilityId'>>;
  mapsPlacePreview?: Resolver<Maybe<ResolversTypes['MapsPlacePreview']>, ParentType, ContextType, RequireFields<QueryMapsPlacePreviewArgs, 'url'>>;
  myBookingClinics?: Resolver<Array<ResolversTypes['BookingClinic']>, ParentType, ContextType>;
  myListingClaims?: Resolver<Array<ResolversTypes['ListingClaim']>, ParentType, ContextType>;
  myListings?: Resolver<Array<ResolversTypes['ManagedListing']>, ParentType, ContextType>;
  myProfessionalProfile?: Resolver<Maybe<ResolversTypes['MyProfessionalProfile']>, ParentType, ContextType>;
  openCorrectionCounts?: Resolver<Array<ResolversTypes['OpenCorrectionCount']>, ParentType, ContextType, RequireFields<QueryOpenCorrectionCountsArgs, 'facilityIds'>>;
  patientBooking?: Resolver<Maybe<ResolversTypes['PatientBookingView']>, ParentType, ContextType, RequireFields<QueryPatientBookingArgs, 'token'>>;
  prefectures?: Resolver<Array<ResolversTypes['Prefecture']>, ParentType, ContextType>;
  professionalLicenseChecks?: Resolver<Array<ResolversTypes['ProfessionalLicenseCheck']>, ParentType, ContextType>;
  publishedLanguages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
  specialties?: Resolver<Array<ResolversTypes['SpecialtyDefinition']>, ParentType, ContextType>;
  specialtyCategories?: Resolver<Array<ResolversTypes['SpecialtyCategoryDefinition']>, ParentType, ContextType>;
  submission?: Resolver<Maybe<ResolversTypes['Submission']>, ParentType, ContextType, RequireFields<QuerySubmissionArgs, 'id'>>;
  submissions?: Resolver<Array<ResolversTypes['Submission']>, ParentType, ContextType, RequireFields<QuerySubmissionsArgs, 'filters'>>;
  submissionsTotalCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType, RequireFields<QuerySubmissionsTotalCountArgs, 'filters'>>;
  suggestCities?: Resolver<Array<ResolversTypes['CitySuggestion']>, ParentType, ContextType, RequireFields<QuerySuggestCitiesArgs, 'input'>>;
  suggestFacilityPlaces?: Resolver<Array<ResolversTypes['FacilityPlaceCandidate']>, ParentType, ContextType, Partial<QuerySuggestFacilityPlacesArgs>>;
  user?: Resolver<Maybe<ResolversTypes['User']>, ParentType, ContextType, RequireFields<QueryUserArgs, 'id'>>;
};

export type SpecialtyCategoryDefinitionResolvers<ContextType = any, ParentType extends ResolversParentTypes['SpecialtyCategoryDefinition'] = ResolversParentTypes['SpecialtyCategoryDefinition']> = {
  code?: Resolver<ResolversTypes['SpecialtyCategory'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  specialties?: Resolver<Array<ResolversTypes['Specialty']>, ParentType, ContextType>;
};

export type SpecialtyDefinitionResolvers<ContextType = any, ParentType extends ResolversParentTypes['SpecialtyDefinition'] = ResolversParentTypes['SpecialtyDefinition']> = {
  categories?: Resolver<Array<ResolversTypes['SpecialtyCategory']>, ParentType, ContextType>;
  code?: Resolver<ResolversTypes['Specialty'], ParentType, ContextType>;
  nameEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nameJa?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type SubmissionResolvers<ContextType = any, ParentType extends ResolversParentTypes['Submission'] = ResolversParentTypes['Submission']> = {
  correction?: Resolver<Maybe<ResolversTypes['FacilityCorrection']>, ParentType, ContextType>;
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  facility?: Resolver<Maybe<ResolversTypes['FacilitySubmission']>, ParentType, ContextType>;
  facilityId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  googleMapsUrl?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  healthcareProfessionalId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  healthcareProfessionalName?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  healthcareProfessionals?: Resolver<Maybe<Array<ResolversTypes['HealthcareProfessionalSubmission']>>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  isApproved?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  isRejected?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  isUnderReview?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  kind?: Resolver<ResolversTypes['SubmissionKind'], ParentType, ContextType>;
  notes?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  spokenLanguages?: Resolver<Array<ResolversTypes['Locale']>, ParentType, ContextType>;
  updatedDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type UserResolvers<ContextType = any, ParentType extends ResolversParentTypes['User'] = ResolversParentTypes['User']> = {
  createdDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  displayName?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  profilePicUrl?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  updatedDate?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type Resolvers<ContextType = any> = {
  AuditLog?: AuditLogResolvers<ContextType>;
  AvailableCity?: AvailableCityResolvers<ContextType>;
  AvailablePrefecture?: AvailablePrefectureResolvers<ContextType>;
  AvailableSpecialty?: AvailableSpecialtyResolvers<ContextType>;
  BookingAnswerView?: BookingAnswerViewResolvers<ContextType>;
  BookingAppointment?: BookingAppointmentResolvers<ContextType>;
  BookingClinic?: BookingClinicResolvers<ContextType>;
  BookingExportColumn?: BookingExportColumnResolvers<ContextType>;
  BookingExportFile?: BookingExportFileResolvers<ContextType>;
  BookingForm?: BookingFormResolvers<ContextType>;
  BookingFormField?: BookingFormFieldResolvers<ContextType>;
  BookingFormFieldCondition?: BookingFormFieldConditionResolvers<ContextType>;
  BookingFormFieldOption?: BookingFormFieldOptionResolvers<ContextType>;
  BookingFormInterpreter?: BookingFormInterpreterResolvers<ContextType>;
  BookingFormType?: BookingFormTypeResolvers<ContextType>;
  BookingPaymentSettings?: BookingPaymentSettingsResolvers<ContextType>;
  BookingPractitioner?: BookingPractitionerResolvers<ContextType>;
  BookingSettings?: BookingSettingsResolvers<ContextType>;
  BookingSmsCode?: BookingSmsCodeResolvers<ContextType>;
  BookingSubmissionDetail?: BookingSubmissionDetailResolvers<ContextType>;
  BookingSubmissionListItem?: BookingSubmissionListItemResolvers<ContextType>;
  BookingSubmissionResult?: BookingSubmissionResultResolvers<ContextType>;
  BookingUploadDownloadUrl?: BookingUploadDownloadUrlResolvers<ContextType>;
  BookingUploadHeader?: BookingUploadHeaderResolvers<ContextType>;
  BookingUploadUrl?: BookingUploadUrlResolvers<ContextType>;
  BookingUploadView?: BookingUploadViewResolvers<ContextType>;
  City?: CityResolvers<ContextType>;
  CitySuggestion?: CitySuggestionResolvers<ContextType>;
  ClinicAvailabilityClosure?: ClinicAvailabilityClosureResolvers<ContextType>;
  ClinicAvailabilityWindow?: ClinicAvailabilityWindowResolvers<ContextType>;
  ClinicBranding?: ClinicBrandingResolvers<ContextType>;
  ClinicInterpreter?: ClinicInterpreterResolvers<ContextType>;
  ClinicInterpreterHours?: ClinicInterpreterHoursResolvers<ContextType>;
  ClinicMember?: ClinicMemberResolvers<ContextType>;
  ClinicMembership?: ClinicMembershipResolvers<ContextType>;
  ClinicSite?: ClinicSiteResolvers<ContextType>;
  ClinicSiteCase?: ClinicSiteCaseResolvers<ContextType>;
  ClinicSiteDoctor?: ClinicSiteDoctorResolvers<ContextType>;
  ClinicSiteDoctorCopy?: ClinicSiteDoctorCopyResolvers<ContextType>;
  ClinicSiteLanguage?: ClinicSiteLanguageResolvers<ContextType>;
  ClinicSiteLocale?: ClinicSiteLocaleResolvers<ContextType>;
  ClinicSiteNotice?: ClinicSiteNoticeResolvers<ContextType>;
  ClinicSitePlan?: ClinicSitePlanResolvers<ContextType>;
  ClinicSiteStep?: ClinicSiteStepResolvers<ContextType>;
  ClinicSiteSummary?: ClinicSiteSummaryResolvers<ContextType>;
  ClinicSiteTheme?: ClinicSiteThemeResolvers<ContextType>;
  ClinicWeeklyHours?: ClinicWeeklyHoursResolvers<ContextType>;
  ClinicWordmark?: ClinicWordmarkResolvers<ContextType>;
  Contact?: ContactResolvers<ContextType>;
  CurrentUserAccess?: CurrentUserAccessResolvers<ContextType>;
  DeleteResult?: DeleteResultResolvers<ContextType>;
  Facility?: FacilityResolvers<ContextType>;
  FacilityCorrection?: FacilityCorrectionResolvers<ContextType>;
  FacilityCorrectionChanges?: FacilityCorrectionChangesResolvers<ContextType>;
  FacilityCorrectionResult?: FacilityCorrectionResultResolvers<ContextType>;
  FacilityPlaceCandidate?: FacilityPlaceCandidateResolvers<ContextType>;
  FacilitySubmission?: FacilitySubmissionResolvers<ContextType>;
  HealthcareProfessional?: HealthcareProfessionalResolvers<ContextType>;
  HealthcareProfessionalSubmission?: HealthcareProfessionalSubmissionResolvers<ContextType>;
  HoursRepeat?: HoursRepeatResolvers<ContextType>;
  LanguageDefinition?: LanguageDefinitionResolvers<ContextType>;
  ListingChangeRequest?: ListingChangeRequestResolvers<ContextType>;
  ListingClaim?: ListingClaimResolvers<ContextType>;
  ListingClaimDocumentUploadUrl?: ListingClaimDocumentUploadUrlResolvers<ContextType>;
  ListingClaimReview?: ListingClaimReviewResolvers<ContextType>;
  LocalizedName?: LocalizedNameResolvers<ContextType>;
  ManagedListing?: ManagedListingResolvers<ContextType>;
  ManagedProfessional?: ManagedProfessionalResolvers<ContextType>;
  MapsPlacePreview?: MapsPlacePreviewResolvers<ContextType>;
  Mutation?: MutationResolvers<ContextType>;
  MyProfessionalProfile?: MyProfessionalProfileResolvers<ContextType>;
  OpenCorrectionCount?: OpenCorrectionCountResolvers<ContextType>;
  OpeningHours?: OpeningHoursResolvers<ContextType>;
  PatientBankDetails?: PatientBankDetailsResolvers<ContextType>;
  PatientBookingView?: PatientBookingViewResolvers<ContextType>;
  PatientPaymentInstructions?: PatientPaymentInstructionsResolvers<ContextType>;
  PaymentOption?: PaymentOptionResolvers<ContextType>;
  PaymentQrUploadUrl?: PaymentQrUploadUrlResolvers<ContextType>;
  PhysicalAddress?: PhysicalAddressResolvers<ContextType>;
  Prefecture?: PrefectureResolvers<ContextType>;
  ProfessionalLicenseCheck?: ProfessionalLicenseCheckResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  SpecialtyCategoryDefinition?: SpecialtyCategoryDefinitionResolvers<ContextType>;
  SpecialtyDefinition?: SpecialtyDefinitionResolvers<ContextType>;
  Submission?: SubmissionResolvers<ContextType>;
  User?: UserResolvers<ContextType>;
};

