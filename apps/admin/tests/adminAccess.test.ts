import { describe, expect, it } from 'vitest'
import {
    ADMIN_NAV_ID,
    ADMIN_SCOPE,
    adminNavEntries,
    canOpenAdminSection,
    hasAdminAppAccess,
    isAdminNavActive,
    LOCAL_SITE_ORIGIN,
    PRODUCTION_SITE_ORIGIN,
    siteOrigin
} from '../utils/adminAccess'

// Effective scopes as `roleScopes` in apps/server/src/auth.ts gives them in production.
const MODERATOR = [
    'read:healthcareprofessionals', 'write:healthcareprofessionals', 'delete:healthcareprofessionals',
    'read:facilities', 'write:facilities', 'delete:facilities',
    'read:submissions', 'write:submissions', 'delete:submissions',
    'read:profile', 'write:posts', 'create:bookings', 'write:listing_claims'
]
const ADMIN = [
    ...MODERATOR, 'read:users', 'write:users', 'delete:users', 'read:logs', 'write:logs', 'write:clinic_memberships',
    'purge:healthcareprofessionals'
]
const USER = ['read:healthcareprofessionals', 'read:facilities', 'create:submissions', 'create:bookings', 'read:profile']
const CLINIC_OWNER = ['read:own_clinic_bookings', 'write:own_clinic_bookings', 'write:own_clinic_settings']

describe('permanent delete scope', () => {
    it('is held by admins and not by moderators', () => {
        expect(ADMIN).toContain(ADMIN_SCOPE.purgeHealthcareProfessionals)
        expect(MODERATOR).not.toContain(ADMIN_SCOPE.purgeHealthcareProfessionals)
    })
})

describe('admin app access', () => {
    it('opens for moderators and admins', () => {
        expect(hasAdminAppAccess(MODERATOR)).toBe(true)
        expect(hasAdminAppAccess(ADMIN)).toBe(true)
    })

    it('stays closed to a signed-in user and a clinic owner', () => {
        expect(hasAdminAppAccess(USER)).toBe(false)
        expect(hasAdminAppAccess(CLINIC_OWNER)).toBe(false)
        expect(hasAdminAppAccess([])).toBe(false)
    })
})

describe('admin menu', () => {
    it('never shows clinic accounts to a moderator', () => {
        const ids = adminNavEntries(MODERATOR).map(entry => entry.id)

        expect(ids).toEqual([
            ADMIN_NAV_ID.submissions,
            ADMIN_NAV_ID.listingClaims,
            ADMIN_NAV_ID.changeRequests,
            ADMIN_NAV_ID.licenseChecks,
            ADMIN_NAV_ID.facilities,
            ADMIN_NAV_ID.healthcareProfessionals
        ])
    })

    it('shows clinic accounts to an admin', () => {
        const ids = adminNavEntries(ADMIN).map(entry => entry.id)

        expect(ids).toContain(ADMIN_NAV_ID.clinicAccounts)
    })

    it('is empty for a user who cannot open the app, even with read scopes', () => {
        expect(adminNavEntries(USER)).toEqual([])
    })

    it('opens each list in this app', () => {
        expect(adminNavEntries(ADMIN).map(entry => entry.href))
            .toEqual([
                '/submissions',
                '/claims',
                '/change-requests',
                '/license-checks',
                '/facilities',
                '/healthcare-professionals',
                '/clinics'
            ])
    })

    it('lets a moderator open moderation lists but not clinic accounts', () => {
        expect(canOpenAdminSection(MODERATOR, ADMIN_NAV_ID.submissions)).toBe(true)
        expect(canOpenAdminSection(MODERATOR, ADMIN_NAV_ID.clinicAccounts)).toBe(false)
        expect(canOpenAdminSection(ADMIN, ADMIN_NAV_ID.clinicAccounts)).toBe(true)
        expect(canOpenAdminSection(USER, ADMIN_NAV_ID.facilities)).toBe(false)
    })

    it('links to the local site on the local API', () => {
        expect(siteOrigin(true)).toBe(LOCAL_SITE_ORIGIN)
        expect(siteOrigin(false)).toBe(PRODUCTION_SITE_ORIGIN)
    })
})

describe('isAdminNavActive', () => {
    it('marks the section and the pages under it', () => {
        expect(isAdminNavActive('/submissions', '/submissions')).toBe(true)
        expect(isAdminNavActive('/submissions/abc', '/submissions')).toBe(true)
    })

    it('does not mark a section that only shares a prefix', () => {
        expect(isAdminNavActive('/submissions-archive', '/submissions')).toBe(false)
    })
})
