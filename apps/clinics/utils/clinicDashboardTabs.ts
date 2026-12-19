import { ClinicMemberRole, type BookingClinic } from '@findadoc/graphql'

const CLINIC_DASHBOARD_TABS = ['requests', 'calendar', 'export', 'listing', 'doctors', 'settings', 'team'] as const

export type ClinicDashboardTab = typeof CLINIC_DASHBOARD_TABS[number]

/** Who is looking at the clinic: their membership of it. Being an admin opens no tab here. */
type ClinicViewer = Pick<BookingClinic, 'role'>

/** Clinic member: owner or staff of this clinic. Only members see its bookings. */
export function isClinicMember(clinic: ClinicViewer): boolean {
    return clinic.role === ClinicMemberRole.Owner || clinic.role === ClinicMemberRole.Staff
}

/** Clinic owner: changes settings, payment, interpreters, and staff. */
export function isClinicOwner(clinic: ClinicViewer): boolean {
    return clinic.role === ClinicMemberRole.Owner
}

/**
 * Tabs this user sees on one clinic's dashboard. `clinic` is their booking membership, null when the
 * clinic takes no bookings with us; `listing` is their listing membership, null before a verified
 * claim (apps/server/docs/listing-claims.md). Booking members get requests, the calendar, and Export;
 * listing members get Listing, and listing owners Doctors; booking owners also get Settings and Team.
 * An admin sets up clinic accounts in the admin app, so an admin who is not a member gets no tab.
 */
export function clinicDashboardTabs(
    clinic: ClinicViewer | null,
    listing: ClinicViewer | null = null
): ClinicDashboardTab[] {
    const tabs: ClinicDashboardTab[] = []
    const bookingMember = clinic !== null && isClinicMember(clinic)
    if (bookingMember) {
        tabs.push('requests', 'calendar', 'export')
    }
    if (listing !== null && isClinicMember(listing)) {
        tabs.push('listing')
        if (isClinicOwner(listing)) {
            tabs.push('doctors')
        }
    }
    if (bookingMember && isClinicOwner(clinic)) {
        tabs.push('settings', 'team')
    }
    return tabs
}

export type ClinicDashboardTabGroupId = 'bookings' | 'clinic'

const BOOKING_TABS: readonly ClinicDashboardTab[] = ['requests', 'calendar', 'export']

/**
 * Splits the tabs into Bookings (requests, calendar, export) and Clinic (listing, doctors, settings,
 * team), keeping their order and leaving out an empty group, so a long tab list reads in two parts.
 */
export function clinicDashboardTabGroups<T extends { id: ClinicDashboardTab }>(
    tabs: readonly T[]
): { id: ClinicDashboardTabGroupId, tabs: T[] }[] {
    const bookings = tabs.filter(tab => BOOKING_TABS.includes(tab.id))
    const clinic = tabs.filter(tab => !BOOKING_TABS.includes(tab.id))
    const groups = [
        { id: 'bookings' as const, tabs: bookings },
        { id: 'clinic' as const, tabs: clinic }
    ]
    return groups.filter(group => group.tabs.length > 0)
}

function isClinicDashboardTab(value: unknown): value is ClinicDashboardTab {
    return CLINIC_DASHBOARD_TABS.some(tab => tab === value)
}

/** The `?tab=` value when this user has that tab, else their first tab. */
export function selectedClinicDashboardTab(
    requested: unknown,
    tabs: readonly ClinicDashboardTab[]
): ClinicDashboardTab {
    if (isClinicDashboardTab(requested) && tabs.includes(requested)) {
        return requested
    }
    return tabs[0] ?? 'requests'
}
