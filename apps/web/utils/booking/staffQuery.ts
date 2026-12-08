import { gql } from 'graphql-request'
import type {
    BookingAppointment,
    BookingAppointmentStatus,
    BookingClinic,
    BookingFormType,
    BookingExportColumn,
    BookingExportFile,
    BookingExportInput,
    BookingPractitioner,
    BookingSettings,
    BookingSubmissionDetail,
    BookingSubmissionListItem,
    BookingSubmissionSearchFilters,
    BookingUploadDisposition,
    BookingUploadDownloadUrl,
    ClinicAvailabilityClosure,
    ClinicAvailabilityWindow,
    ClinicMember,
    ClinicInterpreter,
    ClinicMemberRole,
    ClinicWeeklyHours,
    CreateClinicAvailabilityClosureInput,
    CreateClinicAvailabilityWindowInput,
    DeleteResult,
    SaveClinicInterpreterInput,
    SetBookingInterpretationInput,
    SetBookingSmsInput,
    SetClinicWeeklyHoursInput,
    UpdateBookingSettingsInput
} from '@findadoc/graphql'
import type { ErrorCode } from '@findadoc/web-base/typedefs/serverResponse'
import { gqlClient, graphQLClientRequestWithRetry, initializeGqlClient } from '@findadoc/web-base/utils/graphql'
import { CLINIC_BRANDING_FIELDS } from '~/utils/booking/clinicBranding'

/**
 * Staff booking reads and writes. The API limits every call to the clinics the
 * signed-in user belongs to; moderators reach every clinic.
 */

// Fields on both BookingSubmissionListItem and BookingSubmissionDetail.
const BOOKING_SUBMISSION_FIELDS = `
  id
  clinicSiteId
  facilityId
  clinicSiteSlug
  clinicName
  locale
  status
  formDefinitionId
  formVersion
  startsAt
  endsAt
  appointmentId
  appointmentStatus
  paymentMethod
  createdDate
  updatedDate
`

// patientName and hasIdentityUploads are list-only. The detail has the answers and uploads instead.
const BOOKING_LIST_ITEM_FIELDS = `
  ${BOOKING_SUBMISSION_FIELDS}
  patientName
  hasIdentityUploads
`

const BOOKING_DETAIL_FIELDS = `
  ${BOOKING_SUBMISSION_FIELDS}
  smsOptIn
  cancelledBy
  statusReason
  statusReasonPurgedAt
  practitionerId
  practitionerNames { firstName middleName lastName locale }
  spokenLanguages
  interpreterLabel
  service
  answersPurgedAt
  answers { fieldId value labelKey }
  uploads {
    id
    fieldId
    fileName
    contentType
    sensitivity
    retainUntil
    purgedAt
    byteSize
  }
`

const APPOINTMENT_FIELDS = `
  id
  bookingSubmissionId
  facilityId
  startsAt
  endsAt
  durationMinutes
  status
  patientName
  practitionerId
`

const CLINIC_FIELDS = `
  facilityId
  clinicName
  clinicSiteSlug
  role
  isAdmin
  requestedCount
  takesPayment
  ${CLINIC_BRANDING_FIELDS}
`

const MEMBER_FIELDS = `
  id
  facilityId
  email
  role
  claimed
  createdDate
`

const SETTINGS_FIELDS = `
  facilityId
  allowedDurations
  defaultDuration
  formDefinitionIds
  offerableFormDefinitionIds
  offersInterpretation
  canChangeInterpretation
  offersSms
  canChangeSms
  clinicLanguages
`

const WINDOW_FIELDS = `
  id
  clinicSiteId
  facilityId
  practitionerId
  startsAt
  endsAt
  createdDate
`

const WEEKLY_HOURS_FIELDS = `
  id
  facilityId
  practitionerId
  weekday
  startMinute
  endMinute
  repeat {
    recurrence
    intervalWeeks
    anchorDate
    weekOfMonth
    startsOn
    endsOn
  }
`

const CLOSURE_FIELDS = `
  id
  facilityId
  practitionerId
  startsAt
  endsAt
  reason
  createdDate
`

const listQuery = gql`
  query BookingSubmissions($filters: BookingSubmissionSearchFilters!) {
    bookingSubmissions(filters: $filters) {
      ${BOOKING_LIST_ITEM_FIELDS}
    }
    bookingSubmissionsTotalCount(filters: $filters)
  }
`

const detailQuery = gql`
  query BookingSubmission($id: ID!) {
    bookingSubmission(id: $id) {
      ${BOOKING_DETAIL_FIELDS}
    }
  }
`

const exportColumnsQuery = gql`
  query BookingExportColumns($facilityId: ID!) {
    bookingExportColumns(facilityId: $facilityId) {
      id
      labelKey
      group
      valueLabelKeys
    }
  }
`

const exportQuery = gql`
  query BookingSubmissionsExport($input: BookingExportInput!) {
    bookingSubmissionsExport(input: $input) {
      fileName
      contentType
      contentBase64
      rowCount
      truncated
    }
  }
`

const downloadMutation = gql`
  mutation BookingUploadDownloadUrl($uploadId: ID!, $disposition: BookingUploadDisposition) {
    bookingUploadDownloadUrl(uploadId: $uploadId, disposition: $disposition) {
      uploadId
      downloadUrl
      expiresAt
    }
  }
`

const availabilityQuery = gql`
  query ClinicAvailabilityWindows($clinicSiteId: ID!, $from: String!, $to: String!) {
    clinicAvailabilityWindows(clinicSiteId: $clinicSiteId, from: $from, to: $to) {
      ${WINDOW_FIELDS}
    }
  }
`

const calendarQuery = gql`
  query ClinicCalendar($clinicId: ID!, $from: String!, $to: String!) {
    clinicAvailabilityWindows(clinicSiteId: $clinicId, from: $from, to: $to) {
      ${WINDOW_FIELDS}
    }
    clinicAppointments(clinicId: $clinicId, from: $from, to: $to) {
      ${APPOINTMENT_FIELDS}
    }
    clinicWeeklyHours(clinicId: $clinicId) {
      ${WEEKLY_HOURS_FIELDS}
    }
    clinicAvailabilityClosures(clinicId: $clinicId, from: $from, to: $to) {
      ${CLOSURE_FIELDS}
    }
  }
`

export const BOOKING_PRACTITIONER_FIELDS = `
  id
  names { firstName middleName lastName locale }
  spokenLanguages
  specialties
  hasOwnSchedule
`

const practitionersQuery = gql`
  query ClinicPractitioners($clinicId: ID!) {
    clinicPractitioners(clinicId: $clinicId) {
      ${BOOKING_PRACTITIONER_FIELDS}
    }
  }
`

const weeklyHoursQuery = gql`
  query ClinicWeeklyHours($clinicId: ID!) {
    clinicWeeklyHours(clinicId: $clinicId) {
      ${WEEKLY_HOURS_FIELDS}
    }
  }
`

const setWeeklyHoursMutation = gql`
  mutation SetClinicWeeklyHours($input: SetClinicWeeklyHoursInput!) {
    setClinicWeeklyHours(input: $input) {
      ${WEEKLY_HOURS_FIELDS}
    }
  }
`

const createClosureMutation = gql`
  mutation CreateClinicAvailabilityClosure($input: CreateClinicAvailabilityClosureInput!) {
    createClinicAvailabilityClosure(input: $input) {
      ${CLOSURE_FIELDS}
    }
  }
`

const deleteClosureMutation = gql`
  mutation DeleteClinicAvailabilityClosure($id: ID!) {
    deleteClinicAvailabilityClosure(id: $id) {
      isSuccessful
    }
  }
`

const createAvailabilityMutation = gql`
  mutation CreateClinicAvailabilityWindow($input: CreateClinicAvailabilityWindowInput!) {
    createClinicAvailabilityWindow(input: $input) {
      ${WINDOW_FIELDS}
    }
  }
`

const deleteAvailabilityMutation = gql`
  mutation DeleteClinicAvailabilityWindow($id: ID!) {
    deleteClinicAvailabilityWindow(id: $id) {
      isSuccessful
    }
  }
`

const updateStatusMutation = gql`
  mutation UpdateBookingAppointmentStatus($input: UpdateBookingAppointmentStatusInput!) {
    updateBookingAppointmentStatus(input: $input) {
      ${APPOINTMENT_FIELDS}
    }
  }
`

const myClinicsQuery = gql`
  query MyBookingClinics {
    myBookingClinics {
      ${CLINIC_FIELDS}
    }
  }
`

const allClinicsQuery = gql`
  query BookingClinics {
    bookingClinics {
      ${CLINIC_FIELDS}
    }
  }
`

const clinicQuery = gql`
  query BookingClinic($facilityId: ID!) {
    bookingClinic(facilityId: $facilityId) {
      ${CLINIC_FIELDS}
    }
  }
`

const clinicAdminQuery = gql`
  query BookingClinicAdmin($facilityId: ID!) {
    bookingSettings(facilityId: $facilityId) {
      ${SETTINGS_FIELDS}
    }
    clinicMembers(facilityId: $facilityId) {
      ${MEMBER_FIELDS}
    }
    bookingFormTypes {
      id
      version
      labelKey
    }
  }
`

const inviteMutation = gql`
  mutation InviteClinicMember($input: InviteClinicMemberInput!) {
    inviteClinicMember(input: $input) {
      ${MEMBER_FIELDS}
    }
  }
`

const removeMemberMutation = gql`
  mutation RemoveClinicMember($id: ID!) {
    removeClinicMember(id: $id) {
      isSuccessful
    }
  }
`

const updateSettingsMutation = gql`
  mutation UpdateBookingSettings($input: UpdateBookingSettingsInput!) {
    updateBookingSettings(input: $input) {
      ${SETTINGS_FIELDS}
    }
  }
`

const READ = { retryAmount: 1, abortAfterMs: 10000 }
const WRITE = { retryAmount: 0, abortAfterMs: 8000 }

async function request<T>(
    document: string,
    variables: Record<string, unknown>,
    options: { retryAmount: number, abortAfterMs: number }
): Promise<T | null> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<T>(
        gqlClient.request.bind(gqlClient),
        document,
        variables,
        options
    )
    return response.hasErrors ? null : response.data
}

export async function fetchBookingSubmissions(filters: BookingSubmissionSearchFilters): Promise<{
    rows: BookingSubmissionListItem[]
    totalCount: number
}> {
    const data = await request<{
        bookingSubmissions: BookingSubmissionListItem[]
        bookingSubmissionsTotalCount: number
    }>(listQuery, { filters }, READ)
    return {
        rows: data?.bookingSubmissions ?? [],
        totalCount: data?.bookingSubmissionsTotalCount ?? 0
    }
}

/** The columns a clinic member may export (#207), or null when the clinic could not be read. */
export async function fetchBookingExportColumns(facilityId: string): Promise<BookingExportColumn[] | null> {
    const data = await request<{ bookingExportColumns: BookingExportColumn[] }>(
        exportColumnsQuery,
        { facilityId },
        READ
    )
    return data?.bookingExportColumns ?? null
}

/** One export file built by the API (#207), or the error code it refused with. */
export async function fetchBookingExportFile(
    input: BookingExportInput
): Promise<{ file: BookingExportFile } | { errorCode: ErrorCode | null }> {
    initializeGqlClient()
    const response = await graphQLClientRequestWithRetry<{ bookingSubmissionsExport: BookingExportFile }>(
        gqlClient.request.bind(gqlClient),
        exportQuery,
        { input },
        // Building a year of requests takes a while, and the same file is not worth asking for twice.
        { retryAmount: 0, abortAfterMs: 30000 }
    )
    if (response.hasErrors) {
        return { errorCode: response.errors?.[0]?.code ?? null }
    }
    return { file: response.data.bookingSubmissionsExport }
}

export async function fetchBookingSubmissionDetail(id: string): Promise<BookingSubmissionDetail | null> {
    const data = await request<{ bookingSubmission: BookingSubmissionDetail | null }>(detailQuery, { id }, READ)
    return data?.bookingSubmission ?? null
}

/** INLINE opens the file in the browser (Preview); ATTACHMENT saves it (Download). */
export async function requestBookingUploadDownloadUrl(
    uploadId: string,
    disposition: BookingUploadDisposition
): Promise<BookingUploadDownloadUrl | null> {
    const data = await request<{ bookingUploadDownloadUrl: BookingUploadDownloadUrl }>(
        downloadMutation,
        { uploadId, disposition },
        WRITE
    )
    return data?.bookingUploadDownloadUrl ?? null
}

export async function fetchClinicAvailabilityWindows(
    clinicSiteId: string,
    from: string,
    to: string
): Promise<ClinicAvailabilityWindow[]> {
    const data = await request<{ clinicAvailabilityWindows: ClinicAvailabilityWindow[] }>(
        availabilityQuery,
        { clinicSiteId, from, to },
        READ
    )
    return data?.clinicAvailabilityWindows ?? []
}

/** Availability, weekly hours, closures, and appointments for one calendar range. Null when the request failed. */
export async function fetchClinicCalendar(clinicId: string, from: string, to: string): Promise<{
    windows: ClinicAvailabilityWindow[]
    appointments: BookingAppointment[]
    weeklyHours: ClinicWeeklyHours[]
    closures: ClinicAvailabilityClosure[]
} | null> {
    const data = await request<{
        clinicAvailabilityWindows: ClinicAvailabilityWindow[]
        clinicAppointments: BookingAppointment[]
        clinicWeeklyHours: ClinicWeeklyHours[]
        clinicAvailabilityClosures: ClinicAvailabilityClosure[]
    }>(calendarQuery, { clinicId, from, to }, READ)
    if (data === null) {
        return null
    }
    return {
        windows: data.clinicAvailabilityWindows ?? [],
        appointments: data.clinicAppointments ?? [],
        weeklyHours: data.clinicWeeklyHours ?? [],
        closures: data.clinicAvailabilityClosures ?? []
    }
}

/** Doctors at one clinic, for the schedule picker. Empty when the request failed. */
export async function fetchClinicPractitioners(clinicId: string): Promise<BookingPractitioner[]> {
    const data = await request<{ clinicPractitioners: BookingPractitioner[] }>(practitionersQuery, { clinicId }, READ)
    return data?.clinicPractitioners ?? []
}

export async function fetchClinicWeeklyHours(clinicId: string): Promise<ClinicWeeklyHours[] | null> {
    const data = await request<{ clinicWeeklyHours: ClinicWeeklyHours[] }>(weeklyHoursQuery, { clinicId }, READ)
    return data === null ? null : data.clinicWeeklyHours ?? []
}

export async function setClinicWeeklyHours(input: SetClinicWeeklyHoursInput): Promise<ClinicWeeklyHours[] | null> {
    const data = await request<{ setClinicWeeklyHours: ClinicWeeklyHours[] }>(setWeeklyHoursMutation, { input }, WRITE)
    return data?.setClinicWeeklyHours ?? null
}

export async function createClinicAvailabilityClosure(
    input: CreateClinicAvailabilityClosureInput
): Promise<ClinicAvailabilityClosure | null> {
    const data = await request<{ createClinicAvailabilityClosure: ClinicAvailabilityClosure }>(
        createClosureMutation,
        { input },
        WRITE
    )
    return data?.createClinicAvailabilityClosure ?? null
}

export async function deleteClinicAvailabilityClosure(id: string): Promise<DeleteResult | null> {
    const data = await request<{ deleteClinicAvailabilityClosure: DeleteResult }>(
        deleteClosureMutation,
        { id },
        WRITE
    )
    return data?.deleteClinicAvailabilityClosure ?? null
}

export async function createClinicAvailabilityWindow(
    input: CreateClinicAvailabilityWindowInput
): Promise<ClinicAvailabilityWindow | null> {
    const data = await request<{ createClinicAvailabilityWindow: ClinicAvailabilityWindow }>(
        createAvailabilityMutation,
        { input },
        WRITE
    )
    return data?.createClinicAvailabilityWindow ?? null
}

export async function deleteClinicAvailabilityWindow(id: string): Promise<DeleteResult | null> {
    const data = await request<{ deleteClinicAvailabilityWindow: DeleteResult }>(
        deleteAvailabilityMutation,
        { id },
        WRITE
    )
    return data?.deleteClinicAvailabilityWindow ?? null
}

export async function updateAppointmentStatus(
    appointmentId: string,
    status: BookingAppointmentStatus,
    reason: string
): Promise<BookingAppointment | null> {
    const data = await request<{ updateBookingAppointmentStatus: BookingAppointment }>(
        updateStatusMutation,
        { input: { appointmentId, status, reason: reason.trim() || null } },
        WRITE
    )
    return data?.updateBookingAppointmentStatus ?? null
}

/** Null when the request failed, so the page can tell "no clinics" from "could not load". */
export async function fetchMyBookingClinics(): Promise<BookingClinic[] | null> {
    const data = await request<{ myBookingClinics: BookingClinic[] }>(myClinicsQuery, {}, READ)
    return data === null ? null : data.myBookingClinics ?? []
}

/** Every clinic set up for booking, for admins setting up clinic accounts. Null when the request failed. */
export async function fetchAllBookingClinics(): Promise<BookingClinic[] | null> {
    const data = await request<{ bookingClinics: BookingClinic[] }>(allClinicsQuery, {}, READ)
    return data === null ? null : data.bookingClinics ?? []
}

export async function fetchBookingClinic(facilityId: string): Promise<BookingClinic | null> {
    const data = await request<{ bookingClinic: BookingClinic | null }>(clinicQuery, { facilityId }, READ)
    return data?.bookingClinic ?? null
}

export async function fetchClinicAdmin(facilityId: string): Promise<{
    settings: BookingSettings | null
    members: ClinicMember[]
    formTypes: BookingFormType[]
} | null> {
    const data = await request<{
        bookingSettings: BookingSettings | null
        clinicMembers: ClinicMember[]
        bookingFormTypes: BookingFormType[]
    }>(clinicAdminQuery, { facilityId }, READ)
    if (data === null) {
        return null
    }
    return {
        settings: data.bookingSettings ?? null,
        members: data.clinicMembers ?? [],
        formTypes: data.bookingFormTypes ?? []
    }
}

export async function inviteClinicMember(
    facilityId: string,
    email: string,
    role: ClinicMemberRole
): Promise<ClinicMember | null> {
    const data = await request<{ inviteClinicMember: ClinicMember }>(
        inviteMutation,
        { input: { facilityId, email: email.trim(), role } },
        WRITE
    )
    return data?.inviteClinicMember ?? null
}

export async function removeClinicMember(id: string): Promise<boolean> {
    const data = await request<{ removeClinicMember: DeleteResult }>(removeMemberMutation, { id }, WRITE)
    return data?.removeClinicMember.isSuccessful === true
}

export async function updateBookingSettings(input: UpdateBookingSettingsInput): Promise<BookingSettings | null> {
    const data = await request<{ updateBookingSettings: BookingSettings }>(updateSettingsMutation, { input }, WRITE)
    return data?.updateBookingSettings ?? null
}

const setInterpretationMutation = gql`
  mutation SetBookingInterpretation($input: SetBookingInterpretationInput!) {
    setBookingInterpretation(input: $input) {
      ${SETTINGS_FIELDS}
    }
  }
`

/** Admins only (#205). The API refuses a clinic member, owners included. */
export async function setBookingInterpretation(input: SetBookingInterpretationInput): Promise<BookingSettings | null> {
    const data = await request<{ setBookingInterpretation: BookingSettings }>(
        setInterpretationMutation,
        { input },
        WRITE
    )
    return data?.setBookingInterpretation ?? null
}

const setSmsMutation = gql`
  mutation SetBookingSms($input: SetBookingSmsInput!) {
    setBookingSms(input: $input) {
      ${SETTINGS_FIELDS}
    }
  }
`

/** Admins only (#206). The API refuses a clinic member, owners included. */
export async function setBookingSms(input: SetBookingSmsInput): Promise<BookingSettings | null> {
    const data = await request<{ setBookingSms: BookingSettings }>(setSmsMutation, { input }, WRITE)
    return data?.setBookingSms ?? null
}

const INTERPRETER_FIELDS = `
  id
  facilityId
  label
  languages
  capacity
  hours { weekday startMinute endMinute }
`

const interpretersQuery = gql`
  query ClinicInterpreters($facilityId: ID!) {
    clinicInterpreters(facilityId: $facilityId) {
      ${INTERPRETER_FIELDS}
    }
  }
`

const saveInterpreterMutation = gql`
  mutation SaveClinicInterpreter($input: SaveClinicInterpreterInput!) {
    saveClinicInterpreter(input: $input) {
      ${INTERPRETER_FIELDS}
    }
  }
`

const deleteInterpreterMutation = gql`
  mutation DeleteClinicInterpreter($id: ID!) {
    deleteClinicInterpreter(id: $id) {
      isSuccessful
    }
  }
`

/** A clinic's interpreters (#205). Null when the call fails. */
export async function fetchClinicInterpreters(facilityId: string): Promise<ClinicInterpreter[] | null> {
    const data = await request<{ clinicInterpreters: ClinicInterpreter[] }>(interpretersQuery, { facilityId }, READ)
    return data?.clinicInterpreters ?? null
}

export async function saveClinicInterpreter(input: SaveClinicInterpreterInput): Promise<ClinicInterpreter | null> {
    const data = await request<{ saveClinicInterpreter: ClinicInterpreter }>(saveInterpreterMutation, { input }, WRITE)
    return data?.saveClinicInterpreter ?? null
}

export async function deleteClinicInterpreter(id: string): Promise<boolean> {
    const data = await request<{ deleteClinicInterpreter: { isSuccessful: boolean } }>(
        deleteInterpreterMutation,
        { id },
        WRITE
    )
    return data?.deleteClinicInterpreter.isSuccessful ?? false
}
