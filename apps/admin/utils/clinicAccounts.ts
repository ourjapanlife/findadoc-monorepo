import { gql } from 'graphql-request'
import type { BookingClinic, BookingSettings, ClinicMember, ClinicMemberRole, DeleteResult } from '@findadoc/graphql'
import { gqlClient, graphQLClientRequestWithRetry } from '@findadoc/web-base/utils/graphql'

export type ClinicAccount = Pick<BookingClinic, 'facilityId' | 'clinicName'>

/** The add-ons an admin turns on for a clinic, and whether this user may change them. */
export type ClinicAddOns = Pick<
    BookingSettings,
    'offersInterpretation' | 'canChangeInterpretation' | 'offersSms' | 'canChangeSms'
>

export type ClinicMemberRow = Pick<ClinicMember, 'id' | 'email' | 'role' | 'claimed'>

/** One clinic's account: who can sign in to its dashboard, its add-ons, and whether it takes bookings. */
export type ClinicAccountDetail = {
    clinic: ClinicAccount
    members: ClinicMemberRow[]
    addOns: ClinicAddOns
    /** True when the clinic has a booking plan. A clinic that only claimed its listing has none. */
    hasBookingPlan: boolean
}

const READ = { retryAmount: 1, abortAfterMs: 10000 }
const WRITE = { retryAmount: 0, abortAfterMs: 8000 }

const ADD_ON_FIELDS = `
    offersInterpretation
    canChangeInterpretation
    offersSms
    canChangeSms
`

const MEMBER_FIELDS = `
    id
    email
    role
    claimed
`

const clinicAccountsQuery = gql`
    query AdminClinicAccounts {
        bookingClinics {
            facilityId
            clinicName
        }
    }
`

const clinicAccountQuery = gql`
    query AdminClinicAccount($facilityId: ID!) {
        bookingClinic(facilityId: $facilityId) {
            facilityId
            clinicName
        }
        bookingSettings(facilityId: $facilityId) {
            ${ADD_ON_FIELDS}
        }
        clinicMembers(facilityId: $facilityId) {
            ${MEMBER_FIELDS}
        }
        bookingClinics {
            facilityId
        }
    }
`

const clinicMembersQuery = gql`
    query AdminClinicMembers($facilityId: ID!) {
        clinicMembers(facilityId: $facilityId) {
            ${MEMBER_FIELDS}
        }
    }
`

const inviteMutation = gql`
    mutation AdminInviteClinicMember($input: InviteClinicMemberInput!) {
        inviteClinicMember(input: $input) {
            ${MEMBER_FIELDS}
        }
    }
`

const removeMutation = gql`
    mutation AdminRemoveClinicMember($id: ID!) {
        removeClinicMember(id: $id) {
            isSuccessful
        }
    }
`

const interpretationMutation = gql`
    mutation AdminSetBookingInterpretation($input: SetBookingInterpretationInput!) {
        setBookingInterpretation(input: $input) {
            ${ADD_ON_FIELDS}
        }
    }
`

const smsMutation = gql`
    mutation AdminSetBookingSms($input: SetBookingSmsInput!) {
        setBookingSms(input: $input) {
            ${ADD_ON_FIELDS}
        }
    }
`

async function request<T>(
    document: string,
    variables: Record<string, unknown>,
    options: typeof READ
): Promise<T | null> {
    const response = await graphQLClientRequestWithRetry<T>(
        gqlClient.request.bind(gqlClient),
        document,
        variables,
        options
    )
    return response.hasErrors ? null : response.data ?? null
}

/** Every clinic that has a booking account, for the admin list. Null when the API refused. */
export async function fetchClinicAccounts(): Promise<ClinicAccount[] | null> {
    const data = await request<{ bookingClinics: ClinicAccount[] | null }>(clinicAccountsQuery, {}, READ)
    return data === null ? null : data.bookingClinics ?? []
}

/**
 * One clinic's members and add-ons. Undefined when the clinic has no booking account, null when the
 * API refused or did not answer.
 */
export async function fetchClinicAccount(facilityId: string): Promise<ClinicAccountDetail | null | undefined> {
    const data = await request<{
        bookingClinic: ClinicAccount | null
        bookingSettings: ClinicAddOns | null
        clinicMembers: ClinicMemberRow[] | null
        bookingClinics: Pick<BookingClinic, 'facilityId'>[] | null
    }>(clinicAccountQuery, { facilityId }, READ)
    if (data === null) {
        return null
    }
    if (data.bookingClinic === null || data.bookingSettings === null) {
        return undefined
    }
    return {
        clinic: data.bookingClinic,
        members: data.clinicMembers ?? [],
        addOns: data.bookingSettings,
        // bookingClinics lists only the clinics with a booking plan.
        hasBookingPlan: (data.bookingClinics ?? []).some(clinic => clinic.facilityId === facilityId)
    }
}

/** The clinic's members alone, to refresh them after an invite or a removal. Null when the API refused. */
export async function fetchClinicMembers(facilityId: string): Promise<ClinicMemberRow[] | null> {
    const data = await request<{ clinicMembers: ClinicMemberRow[] | null }>(clinicMembersQuery, { facilityId }, READ)
    return data === null ? null : data.clinicMembers ?? []
}

/** Invites an email as the clinic's owner or staff. Null when the API refused. */
export async function inviteClinicMember(
    facilityId: string,
    email: string,
    role: ClinicMemberRole
): Promise<ClinicMemberRow | null> {
    const data = await request<{ inviteClinicMember: ClinicMemberRow }>(
        inviteMutation,
        { input: { facilityId, email: email.trim(), role } },
        WRITE
    )
    return data?.inviteClinicMember ?? null
}

export async function removeClinicMember(id: string): Promise<boolean> {
    const data = await request<{ removeClinicMember: DeleteResult }>(removeMutation, { id }, WRITE)
    return data?.removeClinicMember.isSuccessful === true
}

export const CLINIC_ADD_ON = {
    interpretation: 'interpretation',
    sms: 'sms'
} as const

export type ClinicAddOn = typeof CLINIC_ADD_ON[keyof typeof CLINIC_ADD_ON]

/** Turns one add-on on or off and returns the saved add-ons. Null when the API refused. */
export async function setClinicAddOn(
    facilityId: string,
    addOn: ClinicAddOn,
    enabled: boolean
): Promise<ClinicAddOns | null> {
    if (addOn === CLINIC_ADD_ON.interpretation) {
        const data = await request<{ setBookingInterpretation: ClinicAddOns }>(
            interpretationMutation,
            { input: { facilityId, offersInterpretation: enabled } },
            WRITE
        )
        return data?.setBookingInterpretation ?? null
    }
    const data = await request<{ setBookingSms: ClinicAddOns }>(
        smsMutation,
        { input: { facilityId, offersSms: enabled } },
        WRITE
    )
    return data?.setBookingSms ?? null
}

const bookingPlanMutation = gql`
    mutation AdminSetBookingPlan($input: SetBookingPlanInput!) {
        setBookingPlan(input: $input)
    }
`

/**
 * Lets the clinic take bookings, or stops it. Returns whether it now has a booking plan, or null when
 * the API refused. A clinic without a plan keeps its managed listing, but no booking tabs.
 */
export async function setBookingPlan(facilityId: string, enabled: boolean): Promise<boolean | null> {
    const data = await request<{ setBookingPlan: boolean }>(bookingPlanMutation, { input: { facilityId, enabled } }, WRITE)
    return data === null ? null : data.setBookingPlan
}
