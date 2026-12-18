import { describe, expect, it } from 'vitest'
import { ModerationScreen } from '~/stores/moderationScreenStore'
import {
    ADMIN_NAV_GROUP,
    ADMIN_NAV_ID,
    adminHeaderEntries,
    adminNavEntries,
    canOpenAdminSection,
    isAdminHeaderEntryActive
} from '~/utils/adminAccess'
import { listingClaimPath, moderationRoute } from '~/utils/moderationRoutes'

// Effective scopes as roleScopes in apps/server/src/auth.ts gives them in production.
const MODERATOR = ['read:submissions', 'read:facilities', 'read:healthcareprofessionals', 'write:listing_claims']
const ADMIN = [...MODERATOR, 'read:users', 'write:clinic_memberships']
const OLD_MODERATOR = ['read:submissions', 'read:facilities', 'read:healthcareprofessionals']
const USER = ['read:healthcareprofessionals', 'read:facilities', 'create:submissions', 'write:listing_claims']

const VERIFICATION_IDS = [ADMIN_NAV_ID.listingClaims, ADMIN_NAV_ID.changeRequests, ADMIN_NAV_ID.licenseChecks]

describe('verification menu', () => {
    it('shows the three queues to a moderator with write:listing_claims', () => {
        const ids = adminNavEntries(MODERATOR).map(entry => entry.id)

        expect(ids).toEqual(expect.arrayContaining(VERIFICATION_IDS))
        expect(ids).not.toContain(ADMIN_NAV_ID.clinicAccounts)
    })

    it('hides the queues without write:listing_claims', () => {
        const ids = adminNavEntries(OLD_MODERATOR).map(entry => entry.id)

        for (const id of VERIFICATION_IDS) {
            expect(ids).not.toContain(id)
            expect(canOpenAdminSection(OLD_MODERATOR, id)).toBe(false)
        }
    })

    it('stays closed to a user who cannot open the app, even with the scope', () => {
        expect(adminNavEntries(USER)).toEqual([])
        expect(canOpenAdminSection(USER, ADMIN_NAV_ID.listingClaims)).toBe(false)
    })

    it('lets moderators and admins open each queue', () => {
        for (const id of VERIFICATION_IDS) {
            expect(canOpenAdminSection(MODERATOR, id)).toBe(true)
            expect(canOpenAdminSection(ADMIN, id)).toBe(true)
        }
    })
})

describe('adminHeaderEntries', () => {
    it('folds the queues into one header link that opens the claims', () => {
        const header = adminHeaderEntries(adminNavEntries(ADMIN))

        expect(header.map(entry => entry.id)).toEqual([
            ADMIN_NAV_ID.submissions,
            ADMIN_NAV_GROUP.verification,
            ADMIN_NAV_ID.facilities,
            ADMIN_NAV_ID.healthcareProfessionals,
            ADMIN_NAV_ID.clinicAccounts
        ])
        const verification = header.find(entry => entry.id === ADMIN_NAV_GROUP.verification)
        expect(verification?.href).toBe('/claims')
        expect(verification?.hrefs).toEqual(['/claims', '/change-requests', '/license-checks'])
    })

    it('has no verification link without the scope', () => {
        const ids = adminHeaderEntries(adminNavEntries(OLD_MODERATOR)).map(entry => entry.id)

        expect(ids).not.toContain(ADMIN_NAV_GROUP.verification)
    })

    it('marks the verification link on every queue and on one claim', () => {
        const verification = adminHeaderEntries(adminNavEntries(MODERATOR))
            .find(entry => entry.id === ADMIN_NAV_GROUP.verification)
        if (verification === undefined) {
            throw new Error('no verification link')
        }

        expect(isAdminHeaderEntryActive('/license-checks', verification)).toBe(true)
        expect(isAdminHeaderEntryActive(listingClaimPath('claim-1'), verification)).toBe(true)
        expect(isAdminHeaderEntryActive('/submissions', verification)).toBe(false)
    })
})

describe('verification routes', () => {
    it('opens each queue as a list', () => {
        expect(moderationRoute('/claims')).toEqual({ screen: ModerationScreen.List, view: 'claims', id: '' })
        expect(moderationRoute('/change-requests')?.screen).toBe(ModerationScreen.List)
        expect(moderationRoute('/license-checks')?.screen).toBe(ModerationScreen.List)
    })

    it('opens one claim by id', () => {
        expect(moderationRoute(listingClaimPath('claim-1')))
            .toEqual({ screen: ModerationScreen.ListingClaim, view: 'claims', id: 'claim-1' })
    })

    it('has no record page for change requests or licenses, and no new claim', () => {
        expect(moderationRoute('/change-requests/abc')).toBeNull()
        expect(moderationRoute('/license-checks/abc')).toBeNull()
        expect(moderationRoute('/claims/new')).toBeNull()
    })
})
