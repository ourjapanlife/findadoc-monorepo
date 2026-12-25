import { gql } from 'graphql-request'
import type {
    BookingForm,
    BookingSmsCode,
    BookingSubmissionResult,
    BookingUploadUrl,
    Locale,
    PatientBookingView
} from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry, initializeGqlClient } from '@findadoc/web-base/utils/graphql'
import { CLINIC_BRANDING_FIELDS } from '@findadoc/web-base/utils/booking/clinicBranding'
import { ErrorCode, type ServerResponse } from '@findadoc/web-base/typedefs/serverResponse'

/**
 * Why a public booking call failed. `rateLimited` and `openRequestLimit` have their own
 * sentence on the form, and `regionUnavailable` means the visitor is not in Japan.
 * `smsNotOffered` means the clinic stopped offering SMS after the page loaded.
 * `smsPhoneNotMobile` means the patient chose SMS with a number that cannot take a text.
 * `smsCodeInvalid` is a wrong code; `smsCodeExpired` means ask for a new one (also when none was sent);
 * `smsCodeNotSent` means the text with the code could not be sent.
 * `unavailable` means the API did not answer or failed on its side, so trying again may work.
 * Anything else is `failed`.
 */
export type BookingRefusal = 'failed' | 'rateLimited' | 'openRequestLimit' | 'regionUnavailable' | 'smsNotOffered'
  | 'smsPhoneNotMobile' | 'smsCodeInvalid' | 'smsCodeExpired' | 'smsCodeNotSent' | 'unavailable'

const REFUSAL_BY_CODE: ReadonlyArray<[ErrorCode, BookingRefusal]> = [
    [ErrorCode.SMS_PHONE_NOT_MOBILE, 'smsPhoneNotMobile'],
    [ErrorCode.SMS_CODE_INVALID, 'smsCodeInvalid'],
    [ErrorCode.SMS_CODE_EXPIRED, 'smsCodeExpired'],
    [ErrorCode.SMS_CODE_REQUIRED, 'smsCodeExpired'],
    [ErrorCode.SMS_CODE_NOT_SENT, 'smsCodeNotSent']
]

/** No answer, a timeout, a 5xx, or an error on the API's side: not a refusal of this request. */
const UNAVAILABLE_CODES: ReadonlySet<string> = new Set([ErrorCode.NETWORK, ErrorCode.INTERNAL_SERVER_ERROR])

export function bookingRefusal(response: Pick<ServerResponse<unknown>, 'errors'>): BookingRefusal {
    const codes = (response.errors ?? []).map(error => error.code)
    if (codes.includes(ErrorCode.BOOKING_REGION_UNAVAILABLE)) {
        return 'regionUnavailable'
    }
    if (codes.includes(ErrorCode.TOO_MANY_REQUESTS)) {
        return 'rateLimited'
    }
    if (codes.includes(ErrorCode.OPEN_REQUEST_LIMIT)) {
        return 'openRequestLimit'
    }
    // Too many SMS requests: the patient can still book by email, so it reads like SMS being off.
    if (codes.includes(ErrorCode.SMS_NOT_OFFERED) || codes.includes(ErrorCode.SMS_LIMIT_REACHED)) {
        return 'smsNotOffered'
    }
    const sms = REFUSAL_BY_CODE.find(([code]) => codes.includes(code))
    if (sms !== undefined) {
        return sms[1]
    }
    if (codes.length > 0 && codes.every(code => UNAVAILABLE_CODES.has(code))) {
        return 'unavailable'
    }
    return 'failed'
}

export function isBookingRefusal(value: unknown): value is BookingRefusal {
    return value === 'failed'
      || value === 'rateLimited'
      || value === 'openRequestLimit'
      || value === 'regionUnavailable'
      || value === 'smsNotOffered'
      || value === 'smsPhoneNotMobile'
      || value === 'smsCodeInvalid'
      || value === 'smsCodeExpired'
      || value === 'smsCodeNotSent'
      || value === 'unavailable'
}

/** Both Book page boxes: "I am currently in Japan" and the health-data consent. */
export type BookingConfirmations = {
    confirmedInJapan: boolean
    healthDataConsent: boolean
}

export function bookingConfirmationsComplete(confirmations: BookingConfirmations): boolean {
    return confirmations.confirmedInJapan && confirmations.healthDataConsent
}

const BOOKING_FORM_FIELDS = `
  id
  version
  facilityId
  clinicSiteId
  clinicSiteSlug
  clinicName
  clinicNameJa
  themePrimary
  ${CLINIC_BRANDING_FIELDS}
  allowedDurations
  defaultDuration
  fields {
    id
    type
    stepKey
    required
    labelKey
    label
    placeholderKey
    hintKey
    accept
    maxLength
    maxBytes
    min
    max
    sensitivity
    options { value labelKey label }
    showWhen { fieldId equals anyOf }
    phoneRegion
  }
  practitioners {
    id
    names { firstName middleName lastName locale }
    spokenLanguages
    specialties
    hasOwnSchedule
  }
  languages
  offersInterpretation
  interpreters { languages }
  offersSms
`

const bookingFormQuery = gql`
  query BookingForm($clinicSiteId: ID!, $formId: String) {
    bookingForm(clinicSiteId: $clinicSiteId, formId: $formId) {
      ${BOOKING_FORM_FIELDS}
    }
  }
`

const bookingAvailableQuery = gql`
  query BookingAvailable {
    bookingAvailable
  }
`

const createUploadMutation = gql`
  mutation CreateBookingUploadUrl($input: CreateBookingUploadUrlInput!) {
    createBookingUploadUrl(input: $input) {
      uploadId
      objectKey
      uploadUrl
      expiresAt
      headers { name value }
    }
  }
`

const availableStartsQuery = gql`
  query AvailableBookingStarts(
    $clinicSiteId: ID!
    $from: String!
    $to: String!
    $durationMinutes: Int
    $practitionerId: ID
    $spokenLanguages: [Locale!]
  ) {
    availableBookingStarts(
      clinicSiteId: $clinicSiteId
      from: $from
      to: $to
      durationMinutes: $durationMinutes
      practitionerId: $practitionerId
      spokenLanguages: $spokenLanguages
    )
  }
`

const requestSmsCodeMutation = gql`
  mutation RequestBookingSmsCode($input: RequestBookingSmsCodeInput!) {
    requestBookingSmsCode(input: $input) {
      verificationId
      expiresAt
    }
  }
`

const submitBookingMutation = gql`
  mutation SubmitBooking($input: SubmitBookingInput!) {
    submitBooking(input: $input) {
      id
      clinicSiteId
      facilityId
      status
      appointmentId
      appointmentStatus
      createdDate
      manageToken
    }
  }
`

export function bookingClinicKey(form: Pick<BookingForm, 'facilityId' | 'clinicSiteId'>): string {
    return form.facilityId ?? form.clinicSiteId ?? ''
}

export async function fetchBookingForm(clinicId: string, formId?: string): Promise<BookingForm | null> {
    if (!clinicId) {
        return null
    }
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{ bookingForm: BookingForm | null }>(
        gqlClient.request.bind(gqlClient),
        bookingFormQuery,
        { clinicSiteId: clinicId, formId },
        { skipAuth: true, retryAmount: 1, abortAfterMs: 8000 }
    )
    if (response.hasErrors) {
        return null
    }
    return response.data.bookingForm ?? null
}

/**
 * The API's answer to `bookingAvailable`, or null when there is no answer. A failed
 * or timed-out call is not a yes and not a region refusal: the Book page shows neither the
 * form nor the region notice until a retry gets an answer.
 */
export function bookingAvailability(
    response: Pick<ServerResponse<{ bookingAvailable?: boolean | null }>, 'data' | 'hasErrors'>
): boolean | null {
    if (response.hasErrors) {
        return null
    }
    const available = response.data.bookingAvailable
    return typeof available === 'boolean' ? available : null
}

/**
 * Whether the API takes booking requests from this visitor. Booking is offered only to
 * people in Japan, and the server decides. Null means the call failed and nothing
 * was decided. Submit and uploads still check the region on the server.
 */
export async function fetchBookingAvailable(): Promise<boolean | null> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{ bookingAvailable: boolean }>(
        gqlClient.request.bind(gqlClient),
        bookingAvailableQuery,
        {},
        { skipAuth: true, retryAmount: 1, abortAfterMs: 8000 }
    )
    return bookingAvailability(response)
}

export async function requestBookingUploadUrl(input: {
    clinicSiteId: string
    formDefinitionId: string
    fieldId: string
    contentType: string
    fileName: string
    byteSize: number
}): Promise<BookingUploadUrl | BookingRefusal> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{ createBookingUploadUrl: BookingUploadUrl }>(
        gqlClient.request.bind(gqlClient),
        createUploadMutation,
        { input },
        { skipAuth: true, retryAmount: 0, abortAfterMs: 8000 }
    )
    if (response.hasErrors) {
        return bookingRefusal(response)
    }
    return response.data.createBookingUploadUrl
}

/** Texts a code to the patient's mobile for an SMS booking. The code never comes back here. */
export async function requestBookingSmsCode(input: {
    clinicSiteId: string
    phone: string
    locale: string
    confirmedInJapan: boolean
}): Promise<BookingSmsCode | BookingRefusal> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{ requestBookingSmsCode: BookingSmsCode }>(
        gqlClient.request.bind(gqlClient),
        requestSmsCodeMutation,
        { input },
        { skipAuth: true, retryAmount: 0, abortAfterMs: 15000 }
    )
    if (response.hasErrors) {
        return bookingRefusal(response)
    }
    return response.data.requestBookingSmsCode
}

export async function submitBookingForm(input: {
    clinicSiteId: string
    formDefinitionId: string
    formVersion: number
    locale: string
    answers: Array<{ fieldId: string, value?: string | null, uploadId?: string | null }>
    startsAt: string
    durationMinutes: number
    practitionerId?: string | null
    spokenLanguages?: Locale[]
    service?: string | null
    smsOptIn?: boolean
    smsVerificationId?: string
    smsCode?: string
} & BookingConfirmations): Promise<BookingSubmissionResult | BookingRefusal> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{ submitBooking: BookingSubmissionResult }>(
        gqlClient.request.bind(gqlClient),
        submitBookingMutation,
        { input },
        { skipAuth: true, retryAmount: 0, abortAfterMs: 15000 }
    )
    if (response.hasErrors) {
        return bookingRefusal(response)
    }
    return response.data.submitBooking
}

/** Open starts. A doctor narrows them to that doctor; languages narrow "any doctor" to those who speak them. */
export async function fetchAvailableBookingStarts(
    clinicId: string,
    from: string,
    to: string,
    durationMinutes: number,
    choice: { practitionerId?: string | null, spokenLanguages?: readonly Locale[] } = {}
): Promise<string[]> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{
        availableBookingStarts: string[]
    }>(
        gqlClient.request.bind(gqlClient),
        availableStartsQuery,
        {
            clinicSiteId: clinicId,
            from,
            to,
            durationMinutes,
            practitionerId: choice.practitionerId ?? null,
            spokenLanguages: choice.spokenLanguages ?? []
        },
        { skipAuth: true, retryAmount: 1, abortAfterMs: 8000 }
    )
    if (response.hasErrors) {
        return []
    }
    return response.data.availableBookingStarts ?? []
}

const PATIENT_BOOKING_FIELDS = `
  clinicId
  clinicName
  clinicNameJa
  ${CLINIC_BRANDING_FIELDS}
  startsAt
  endsAt
  status
  canCancel
  payment {
    method
    feeJpy
    cardUrl
    cardSentByStaff
    bank { bankName bankBranch accountType accountNumber accountHolder }
    payPayQrDataUrl
  }
`

const patientBookingQuery = gql`
  query PatientBooking($token: String!) {
    patientBooking(token: $token) {
      ${PATIENT_BOOKING_FIELDS}
    }
  }
`

const cancelBookingByTokenMutation = gql`
  mutation CancelBookingByToken($input: CancelBookingByTokenInput!) {
    cancelBookingByToken(input: $input) {
      ${PATIENT_BOOKING_FIELDS}
    }
  }
`

/** The patient's own booking from the private link. Null when the token is unknown. */
export async function fetchPatientBooking(token: string): Promise<PatientBookingView | null | BookingRefusal> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{ patientBooking: PatientBookingView | null }>(
        gqlClient.request.bind(gqlClient),
        patientBookingQuery,
        { token },
        { skipAuth: true, retryAmount: 1, abortAfterMs: 8000 }
    )
    if (response.hasErrors) {
        return bookingRefusal(response)
    }
    return response.data.patientBooking ?? null
}

export async function cancelPatientBooking(token: string, reason: string): Promise<PatientBookingView | BookingRefusal> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{ cancelBookingByToken: PatientBookingView }>(
        gqlClient.request.bind(gqlClient),
        cancelBookingByTokenMutation,
        { input: { token, reason: reason.trim() || null } },
        { skipAuth: true, retryAmount: 0, abortAfterMs: 15000 }
    )
    if (response.hasErrors) {
        return bookingRefusal(response)
    }
    return response.data.cancelBookingByToken
}
