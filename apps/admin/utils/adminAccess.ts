/**
 * Who may use the admin app and what its menu shows. Both come from the user's effective scopes
 * (`currentUserAccess`). The API checks every call again: this only decides what to show.
 */

/** API scope names, as `Scope` in apps/server/src/auth.ts spells them. */
export const ADMIN_SCOPE = {
    readSubmissions: 'read:submissions',
    readFacilities: 'read:facilities',
    readHealthcareProfessionals: 'read:healthcareprofessionals',
    writeClinicMemberships: 'write:clinic_memberships',
    readUsers: 'read:users',
    readLogs: 'read:logs'
} as const

export type AdminScope = typeof ADMIN_SCOPE[keyof typeof ADMIN_SCOPE]

/**
 * A plain signed-in user also holds `read:facilities` and `read:healthcareprofessionals`, so those
 * do not open the app. Moderators hold `read:submissions`; the rest are admin-only.
 */
const ACCESS_SCOPES: readonly AdminScope[] = [
    ADMIN_SCOPE.readSubmissions,
    ADMIN_SCOPE.writeClinicMemberships,
    ADMIN_SCOPE.readUsers,
    ADMIN_SCOPE.readLogs
]

/** True when the scopes open the admin app. */
export function hasAdminAppAccess(scopes: readonly string[]): boolean {
    return ACCESS_SCOPES.some(scope => scopes.includes(scope))
}

export const ADMIN_NAV_ID = {
    submissions: 'submissions',
    facilities: 'facilities',
    healthcareProfessionals: 'healthcare-professionals',
    clinicAccounts: 'clinics'
} as const

export type AdminNavId = typeof ADMIN_NAV_ID[keyof typeof ADMIN_NAV_ID]

type AdminNavRule = { id: AdminNavId, scope: AdminScope }

/** Menu order. Clinic accounts need an admin-only scope, so a moderator never sees it. */
const NAV_RULES: readonly AdminNavRule[] = [
    { id: ADMIN_NAV_ID.submissions, scope: ADMIN_SCOPE.readSubmissions },
    { id: ADMIN_NAV_ID.facilities, scope: ADMIN_SCOPE.readFacilities },
    { id: ADMIN_NAV_ID.healthcareProfessionals, scope: ADMIN_SCOPE.readHealthcareProfessionals },
    { id: ADMIN_NAV_ID.clinicAccounts, scope: ADMIN_SCOPE.writeClinicMemberships }
]

/** `external` is a page on the site, not in this app. */
export type AdminNavEntry = { id: AdminNavId, href: string, external: boolean }

/**
 * Menu entries the scopes allow. Moderation still lives on the site, so each entry opens its view
 * there (`/my-page?view=<id>`) until the pages move into this app.
 */
export function adminNavEntries(scopes: readonly string[], origin: string): AdminNavEntry[] {
    if (!hasAdminAppAccess(scopes)) {
        return []
    }

    return NAV_RULES
        .filter(rule => scopes.includes(rule.scope))
        .map(rule => ({ id: rule.id, href: `${origin}/my-page?view=${rule.id}`, external: true }))
}

export const PRODUCTION_SITE_ORIGIN = 'https://www.findadoc.jp'
export const LOCAL_SITE_ORIGIN = 'http://localhost:3000'

/** The public site the menu links to: the local site when this app runs on the local API. */
export function siteOrigin(useLocalApi: boolean): string {
    return useLocalApi ? LOCAL_SITE_ORIGIN : PRODUCTION_SITE_ORIGIN
}

/** Whether a nav entry is the current page. A link to the site never is. */
export function isAdminNavActive(path: string, href: string): boolean {
    return href.startsWith('/') && (path === href || path.startsWith(`${href}/`))
}
