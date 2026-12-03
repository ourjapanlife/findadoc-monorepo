import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
    ANONYMOUS_USER_SUB,
    authorize,
    authorizeAnyScope,
    buildUserContext,
    getEffectiveScopes,
    isAuthenticatedUser,
    Role,
    Scope,
    withAnyScope
} from '../src/auth'
import { logger } from '../src/logger'
import type { GraphQLResolveInfo } from 'graphql'
import { envVariables } from '../utils/environmentVariables'
import { FastifyRequest } from 'fastify'

// Mock envVariables to control testing environment
beforeEach(() => {
    vi.restoreAllMocks()
})

describe('authorize()', () => {
    it('should skip auth checks in testing environment', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(true)
        const result = authorize({ sub: 'test1', name: 'Test', email: 'findadoctest@test.com', roles: [], scope: '' }, [Scope['read:facilities']])

        expect(result).toBe(true)
    })

    it('should allow Admin to access all admin scopes', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const adminUser = {
            sub: 'adminTest',
            name: 'Findadoc Admin',
            email: 'findadocAdmin@admin.com',
            roles: [Role.Admin],
            scope: ''
        }

        // Admins should have access to all scopes
        expect(authorize(adminUser, [Scope['read:healthcareprofessionals']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:healthcareprofessionals']])).toBe(true)
        expect(authorize(adminUser, [Scope['archive:healthcareprofessionals']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:facilities']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:facilities']])).toBe(true)
        expect(authorize(adminUser, [Scope['archive:facilities']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:submissions']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:submissions']])).toBe(true)
        expect(authorize(adminUser, [Scope['delete:submissions']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:users']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:users']])).toBe(true)
        expect(authorize(adminUser, [Scope['delete:users']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:profile']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:posts']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:logs']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:logs']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:reservations']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:reservations']])).toBe(true)
    })

    it('should allow Moderator to access moderator scopes', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const adminUser = {
            sub: 'moderatorTest',
            name: 'Findadoc moderator',
            email: 'findadocModerator@moderator.com',
            roles: [Role.Moderator],
            scope: ''
        }

        // Moderators should have access to moderator and user scopes
        expect(authorize(adminUser, [Scope['read:healthcareprofessionals']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:healthcareprofessionals']])).toBe(true)
        expect(authorize(adminUser, [Scope['archive:healthcareprofessionals']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:facilities']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:facilities']])).toBe(true)
        expect(authorize(adminUser, [Scope['archive:facilities']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:submissions']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:submissions']])).toBe(true)
        expect(authorize(adminUser, [Scope['delete:submissions']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:profile']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:posts']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:reservations']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:reservations']])).toBe(true)
    })

    it('should not allow Moderator to access admin scopes', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const adminUser = {
            sub: 'moderatorTest',
            name: 'Findadoc moderator',
            email: 'findadocModerator@moderator.com',
            roles: [Role.Moderator],
            scope: ''
        }

        expect(authorize(adminUser, [Scope['read:users']])).toBe(false)
        expect(authorize(adminUser, [Scope['write:users']])).toBe(false)
        expect(authorize(adminUser, [Scope['delete:users']])).toBe(false)
        expect(authorize(adminUser, [Scope['read:logs']])).toBe(false)
        expect(authorize(adminUser, [Scope['write:logs']])).toBe(false)
    })

    it('should allow User to access user scopes', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const adminUser = {
            sub: 'userTest',
            name: 'Findadoc user',
            email: 'findadocUser@auser.com',
            roles: [Role.User],
            scope: ''
        }

        // users should have access to user scopes
        expect(authorize(adminUser, [Scope['read:healthcareprofessionals']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:facilities']])).toBe(true)
        expect(authorize(adminUser, [Scope['create:submissions']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:profile']])).toBe(true)
        expect(authorize(adminUser, [Scope['read:reservations']])).toBe(true)
        expect(authorize(adminUser, [Scope['write:reservations']])).toBe(true)
    })

    it('should not allow User to access moderator or admin scopes', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const adminUser = {
            sub: 'userTest',
            name: 'Findadoc user',
            email: 'findadocUser@auser.com',
            roles: [Role.User],
            scope: ''
        }

        // users should not have access to moderator or admin scopes
        expect(authorize(adminUser, [Scope['write:healthcareprofessionals']])).toBe(false)
        expect(authorize(adminUser, [Scope['archive:healthcareprofessionals']])).toBe(false)
        expect(authorize(adminUser, [Scope['write:facilities']])).toBe(false)
        expect(authorize(adminUser, [Scope['archive:facilities']])).toBe(false)
        expect(authorize(adminUser, [Scope['read:submissions']])).toBe(false)
        expect(authorize(adminUser, [Scope['write:submissions']])).toBe(false)
        expect(authorize(adminUser, [Scope['delete:submissions']])).toBe(false)
        expect(authorize(adminUser, [Scope['read:users']])).toBe(false)
        expect(authorize(adminUser, [Scope['write:users']])).toBe(false)
        expect(authorize(adminUser, [Scope['delete:users']])).toBe(false)
        expect(authorize(adminUser, [Scope['write:posts']])).toBe(false)
        expect(authorize(adminUser, [Scope['read:logs']])).toBe(false)
        expect(authorize(adminUser, [Scope['write:logs']])).toBe(false)
    })

    it('should allow a User from to read facilities', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const normalUser = {
            sub: 'findadocNormalUser',
            name: 'User',
            email: 'findadocUser@user.com',
            roles: [Role.User],
            scope: ''
        }

        expect(authorize(normalUser, [Scope['read:facilities']])).toBe(true)
    })

    it('should deny User from archiving facilities', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const normalUser = {
            sub: 'findadocNormalUser',
            name: 'User',
            email: 'findadocUser@user.com',
            roles: [Role.User],
            scope: ''
        }

        expect(authorize(normalUser, [Scope['archive:facilities']])).toBe(false)
    })

    it('should allow a Moderator to archive facilities', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const modUser = {
            sub: 'findadocMod',
            name: 'findadocModName',
            email: 'findadocMod@findadocMod.com',
            roles: [Role.Moderator],
            scope: ''
        }

        expect(authorize(modUser, [Scope['archive:facilities']])).toBe(true)
    })

    it('should deny Moderator from reading logs', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const modUser = {
            sub: 'findadocMod',
            name: 'findadocModName',
            email: 'findadocMod@findadocMod.com',
            roles: [Role.Moderator],
            scope: ''
        }

        expect(authorize(modUser, [Scope['read:logs']])).toBe(false)
    })

    it('should combine explicit scopes and role-derived scopes', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const modUser = {
            sub: 'findadocMod',
            name: 'findadocModName',
            email: 'findadocMod@findadocMod.com',
            roles: [Role.Moderator],
            scope: Scope['read:logs'] // explicit scope not in Moderator role if we give access to that
        }

        // Moderator role doesn't include read:logs, but explicit scope should allow it
        expect(authorize(modUser, [Scope['read:logs']])).toBe(true)
    })

    it('should allow Admin to archive facilities', () => {
        const findadocAdmin = {
            sub: 'findadocAdmin',
            name: 'Admin',
            email: 'findadocAdmin@findadoc.com',
            roles: [Role.Admin],
            scope: ''
        }

        expect(authorize(findadocAdmin, [Scope['archive:facilities']])).toBe(true)
    })
})

describe('authorizeAnyScope()', () => {
    const reader = { sub: 'auth0|reader', name: 'Reader', email: 'reader@example.com', roles: [Role.User], scope: '' }

    function spyOnLogs() {
        return {
            warn: vi.spyOn(logger, 'warn').mockImplementation(() => logger),
            info: vi.spyOn(logger, 'info').mockImplementation(() => logger)
        }
    }

    it('allows a user who holds a later accepted scope without logging a denial for an earlier one', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const logs = spyOnLogs()

        expect(authorizeAnyScope(reader, [Scope['write:facilities'], Scope['read:facilities']])).toBe(true)
        expect(logs.warn).not.toHaveBeenCalled()
        expect(logs.info).toHaveBeenCalledTimes(1)
        expect(logs.info).toHaveBeenCalledWith(
            'Auth: ✅ User auth0|reader is authorized for the required scopes: read:facilities'
        )
    })

    it('denies a user with none of the accepted scopes and logs the denial once', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const logs = spyOnLogs()

        expect(authorizeAnyScope(reader, [Scope['write:facilities'], Scope['archive:facilities']])).toBe(false)
        expect(logs.warn).toHaveBeenCalledTimes(2)
        expect(logs.warn).toHaveBeenNthCalledWith(
            1,
            'Auth: ❌ User auth0|reader is NOT authorized for the required scopes: write:facilities, archive:facilities'
        )
        expect(logs.warn.mock.calls[1]?.[0]).toMatch(/^Auth: User's current roles User and scopes: /)
        expect(logs.info).not.toHaveBeenCalled()
    })

    it('denies a missing user', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const logs = spyOnLogs()

        expect(authorizeAnyScope(undefined as unknown as typeof reader, [Scope['read:facilities']])).toBe(false)
        expect(logs.warn).toHaveBeenCalledWith('Auth: User is not defined')
    })

    it('skips the check in the testing environment', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(true)

        expect(authorizeAnyScope(reader, [Scope['archive:facilities']])).toBe(true)
    })

    it('allows no one for an empty list', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(true)

        expect(authorizeAnyScope(reader, [])).toBe(false)
    })
})

describe('withAnyScope()', () => {
    const info = {} as GraphQLResolveInfo
    const reader = { sub: 'auth0|reader', name: 'Reader', email: 'reader@example.com', roles: [Role.User], scope: '' }

    it('runs the resolver on a later accepted scope with no denial warning', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger)
        vi.spyOn(logger, 'info').mockImplementation(() => logger)
        const resolver = withAnyScope([Scope['write:facilities'], Scope['read:facilities']], () => 'ran')

        expect(resolver({}, {}, { user: reader }, info)).toBe('ran')
        expect(warn).not.toHaveBeenCalled()
    })

    it('throws UNAUTHORIZED when no accepted scope matches', () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        vi.spyOn(logger, 'warn').mockImplementation(() => logger)
        const resolver = withAnyScope([Scope['write:facilities'], Scope['archive:facilities']], () => 'ran')

        expect(() => resolver({}, {}, { user: reader }, info)).toThrow('User is not authorized')
    })
})

describe('getEffectiveScopes()', () => {
    it('returns empty array for null/undefined user', () => {
        expect(getEffectiveScopes(null)).toEqual([])
        expect(getEffectiveScopes(undefined)).toEqual([])
    })

    it('deduplicates scopes present in both JWT and role-derived lists', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(false)
        const user = {
            sub: 'u1',
            name: 'U',
            email: 'u@u.com',
            roles: [Role.User],
            scope: `${Scope['read:facilities']} ${Scope['read:profile']}`
        }
        const scopes = getEffectiveScopes(user)
        expect(scopes.filter(s => s === Scope['read:facilities']).length).toBe(1)
    })

    it('strips write/delete scopes in production for non-admin non-moderator', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(true)
        const devUser = {
            sub: 'dev1',
            name: 'Dev',
            email: 'd@d.com',
            roles: [Role.Dev],
            scope: ''
        }
        const scopes = getEffectiveScopes(devUser)
        expect(scopes.includes(Scope['write:facilities'])).toBe(false)
        expect(scopes.includes(Scope['read:facilities'])).toBe(true)
        expect(scopes.includes(Scope['create:bookings'])).toBe(true)
    })

    it('strips archive scopes in production from a user whose token claims them (#347)', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(true)
        const tokenUser = {
            sub: 'user1',
            name: 'User',
            email: 'u@u.com',
            roles: [Role.User],
            scope: 'archive:facilities archive:healthcareprofessionals read:facilities'
        }
        const scopes = getEffectiveScopes(tokenUser)
        expect(scopes).not.toContain(Scope['archive:facilities'])
        expect(scopes).not.toContain(Scope['archive:healthcareprofessionals'])
        expect(scopes).toContain(Scope['read:facilities'])
    })

    it('keeps archive scopes in production for a Moderator (#347)', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(true)
        const modUser = { sub: 'mod1', name: 'Mod', email: 'm@m.com', roles: [Role.Moderator], scope: '' }
        const scopes = getEffectiveScopes(modUser)
        expect(scopes).toContain(Scope['archive:facilities'])
        expect(scopes).toContain(Scope['archive:healthcareprofessionals'])
    })

    it('strips write:clinic_memberships in production for Dev', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(true)
        const devUser = {
            sub: 'dev1',
            name: 'Dev',
            email: 'd@d.com',
            roles: [Role.Dev],
            scope: 'write:clinic_memberships'
        }
        expect(getEffectiveScopes(devUser).includes(Scope['write:clinic_memberships'])).toBe(false)
    })

    it.each([Role.Admin, Role.Dev, Role.Moderator, Role.User])('drops the retired every-clinic booking scopes for %s (#192)', role => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(false)
        const user = { sub: 'r1', name: 'Retired', email: 'r@r.com', roles: [role], scope: 'read:bookings write:clinic_availability' }
        const scopes: string[] = getEffectiveScopes(user)
        expect(scopes).not.toContain('read:bookings')
        expect(scopes).not.toContain('write:clinic_availability')
    })

    it('drops the retired delete scopes from the token and keeps the archive scopes for a Moderator (#348)', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(false)
        const mod = {
            sub: 'm1',
            name: 'Mod',
            email: 'm@m.com',
            roles: [Role.Moderator],
            scope: 'delete:facilities delete:healthcareprofessionals'
        }
        const scopes: string[] = getEffectiveScopes(mod)
        expect(scopes).not.toContain('delete:facilities')
        expect(scopes).not.toContain('delete:healthcareprofessionals')
        expect(scopes).toContain(Scope['archive:facilities'])
        expect(scopes).toContain(Scope['archive:healthcareprofessionals'])
    })

    it.each([true, false])('never gives a Moderator the every-clinic account scope (production %s)', production => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(production)
        const mod = {
            sub: 'm1',
            name: 'Mod',
            email: 'm@m.com',
            roles: [Role.Moderator],
            // Even when Auth0 puts them on the token.
            scope: 'read:bookings write:clinic_availability write:clinic_memberships'
        }
        const scopes: string[] = getEffectiveScopes(mod)
        expect(scopes).not.toContain('read:bookings')
        expect(scopes).not.toContain('write:clinic_availability')
        expect(scopes.includes(Scope['write:clinic_memberships'])).toBe(false)
        expect(scopes.includes(Scope['create:bookings'])).toBe(true)
    })

    it('gives an Admin in production the clinic-account scope and no booking scope (#192)', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(true)
        const admin = {
            sub: 'a1',
            name: 'Admin',
            email: 'a@a.com',
            roles: [Role.Admin],
            scope: ''
        }
        const scopes = getEffectiveScopes(admin)
        expect(scopes.includes(Scope['write:clinic_memberships'])).toBe(true)
        expect(scopes.includes(Scope['read:own_clinic_bookings'])).toBe(false)
        expect(scopes.includes(Scope['write:own_clinic_availability'])).toBe(false)
        expect(scopes.includes(Scope['write:own_clinic_settings'])).toBe(false)
    })

    it.each([Role.User, Role.Moderator, Role.Admin])('drops own-clinic scopes the token names for %s', role => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(false)
        const user = {
            sub: 't1',
            name: 'Token',
            email: 't@t.com',
            roles: [role],
            scope: 'read:own_clinic_bookings write:own_clinic_availability write:own_clinic_memberships'
        }
        const scopes = getEffectiveScopes(user)
        expect(scopes.includes(Scope['read:own_clinic_bookings'])).toBe(false)
        expect(scopes.includes(Scope['write:own_clinic_availability'])).toBe(false)
        expect(scopes.includes(Scope['write:own_clinic_memberships'])).toBe(false)
    })

    it('keeps the own-clinic write scopes in production for a clinic owner', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(true)
        const owner = {
            sub: 'o1',
            name: 'Owner',
            email: 'o@o.com',
            roles: [Role.User, Role.FacilityOwner],
            scope: ''
        }
        const scopes = getEffectiveScopes(owner)
        expect(scopes.includes(Scope['write:own_clinic_memberships'])).toBe(true)
        expect(scopes.includes(Scope['write:own_clinic_settings'])).toBe(true)
        expect(scopes.includes(Scope['write:own_clinic_availability'])).toBe(true)
        expect(scopes.includes(Scope['write:clinic_memberships'])).toBe(false)
    })

    it('gives a Moderator who owns a clinic only the own-clinic scopes', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(true)
        const mod = {
            sub: 'm2',
            name: 'Mod',
            email: 'm@m.com',
            roles: [Role.Moderator, Role.FacilityOwner],
            scope: ''
        }
        const scopes = getEffectiveScopes(mod)
        expect(scopes.includes(Scope['read:own_clinic_bookings'])).toBe(true)
        expect(scopes.includes(Scope['write:clinic_memberships'])).toBe(false)
    })

    it('does not strip write scopes in production for Moderator', () => {
        vi.spyOn(envVariables, 'isProduction').mockReturnValue(true)
        const mod = {
            sub: 'm1',
            name: 'Mod',
            email: 'm@m.com',
            roles: [Role.Moderator],
            scope: ''
        }
        expect(getEffectiveScopes(mod).includes(Scope['write:facilities'])).toBe(true)
    })
})

describe('roleScopes invariant: no accidental changes', () => {
    const expectedRoleScopes: Record<Role, Scope[]> = {
        [Role.Admin]: [
            Scope['read:healthcareprofessionals'], Scope['write:healthcareprofessionals'],
            Scope['archive:healthcareprofessionals'],
            Scope['read:facilities'], Scope['write:facilities'], Scope['archive:facilities'],
            Scope['read:submissions'], Scope['write:submissions'], Scope['delete:submissions'],
            Scope['read:users'], Scope['write:users'], Scope['delete:users'],
            Scope['read:profile'],
            Scope['write:posts'],
            Scope['read:logs'], Scope['write:logs'],
            Scope['read:reservations'], Scope['write:reservations'],
            Scope['create:bookings'], Scope['write:clinic_memberships']
        ],
        [Role.Moderator]: [
            Scope['read:healthcareprofessionals'], Scope['write:healthcareprofessionals'],
            Scope['archive:healthcareprofessionals'],
            Scope['read:facilities'], Scope['write:facilities'], Scope['archive:facilities'],
            Scope['read:submissions'], Scope['write:submissions'], Scope['delete:submissions'],
            Scope['read:profile'], 
            Scope['write:posts'],
            Scope['read:reservations'], Scope['write:reservations'],
            Scope['create:bookings']
        ],
        [Role.Dev]: [
            Scope['read:healthcareprofessionals'], Scope['write:healthcareprofessionals'],
            Scope['archive:healthcareprofessionals'],
            Scope['read:facilities'], Scope['write:facilities'], Scope['archive:facilities'],
            Scope['read:submissions'], Scope['write:submissions'], Scope['delete:submissions'],
            Scope['read:users'], Scope['write:users'], Scope['delete:users'],
            Scope['read:profile'], 
            Scope['write:posts'],
            Scope['read:logs'], Scope['write:logs'],
            Scope['read:reservations'], Scope['write:reservations'],
            Scope['create:bookings'], Scope['write:clinic_memberships']
        ],
        [Role.User]: [
            Scope['read:healthcareprofessionals'],
            Scope['read:facilities'],
            Scope['create:submissions'],
            Scope['create:bookings'],
            Scope['read:profile'],
            Scope['read:reservations'], Scope['write:reservations']
        ],
        [Role.FacilityOwner]: [
            Scope['read:own_clinic_bookings'], Scope['write:own_clinic_bookings'], Scope['write:own_clinic_availability'],
            Scope['write:own_clinic_settings'], Scope['write:own_clinic_memberships']
        ],
        [Role.FacilityStaff]: [
            Scope['read:own_clinic_bookings'], Scope['write:own_clinic_bookings'], Scope['write:own_clinic_availability']
        ]
    }

    const allScopes = Object.values(Scope)

    for (const role of Object.values(Role)) {
        it(`${role} should have exactly the expected scopes`, () => {
            vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
            const user = { sub: 'unintendedScopeChange',
                name: 'unintendedScopeChangePerson',
                email: 'unintendedScopeChange@unintendedScopeChange.com',
                roles: [role],
                scope: '' }
            // Check each expected scope is allowed

            expectedRoleScopes[role].forEach(scope => {
                expect(authorize(user, [scope])).toBe(true)
            })
            // Check no unexpected scopes slip in
            allScopes.filter(s => !expectedRoleScopes[role].includes(s)).forEach(scope => {
                expect(authorize(user, [scope])).toBe(false)
            })
        })
    }
})

describe('isAuthenticatedUser()', () => {
    it('rejects the anonymous stub stamped on JWT-less requests', () => {
        expect(isAuthenticatedUser({
            sub: ANONYMOUS_USER_SUB,
            name: 'Anonymous',
            email: '',
            roles: [Role.User],
            scope: ''
        })).toBe(false)
    })

    it('accepts a real Auth0 subject', () => {
        expect(isAuthenticatedUser({
            sub: 'auth0|abc',
            name: 'Someone',
            email: 's@example.com',
            roles: [Role.User],
            scope: ''
        })).toBe(true)
    })

    it('rejects missing users', () => {
        expect(isAuthenticatedUser(null)).toBe(false)
        expect(isAuthenticatedUser(undefined)).toBe(false)
        expect(isAuthenticatedUser({
            sub: '',
            name: '',
            email: '',
            roles: [],
            scope: ''
        })).toBe(false)
    })
})

describe('buildUserContext()', () => {
    it('should map Auth0 roles claim and standard roles', async () => {
        const fakeReq = { user: { sub: 'findadocSubTest', name: 'FindaDocName', email: 'findadocSubTest@FindadocSubTest.com', scope: 'read:profile write:posts', 'https://findadoc.jp/roles': [Role.User] } } as FastifyRequest
        const ctx = await buildUserContext(fakeReq)

        expect(ctx.user.sub).toBe('findadocSubTest')
        expect(ctx.user.name).toBe('FindaDocName')
        expect(ctx.user.email).toBe('findadocSubTest@FindadocSubTest.com')
        expect(ctx.user.scope).toBe('read:profile write:posts')
        expect(ctx.user.roles).toContain(Role.User)
    })

    it('should fallback to standard roles claim if custom claim missing', async () => {
        const fakeReq = { user: { sub: 'fallbackStandardSub',
            name: 'fallbackStandardSub',
            email: 'fallbackStandardSub@fallbackStandardSub.com',
            scope: 'read:facilities',
            roles: [Role.Moderator] } } as FastifyRequest
        const ctx = await buildUserContext(fakeReq)

        expect(ctx.user.roles).toContain(Role.Moderator)
    })

    it('drops facility roles from the token. The API derives them from clinic_memberships', async () => {
        const fakeReq = { user: { sub: 'tokenOwner',
            name: 'TokenOwner',
            email: 'owner@example.com',
            scope: '',
            'https://findadoc.jp/roles': [Role.User, Role.FacilityOwner, Role.FacilityStaff] } } as FastifyRequest
        const ctx = await buildUserContext(fakeReq)

        expect(ctx.user.roles).toEqual([Role.User])
    })

    it('should default to empty roles if none provided', async () => {
        const fakeReq = { user: { sub: 'noRoleSub', name: 'NoRole', email: 'norole@norole.com', scope: '' } } as FastifyRequest
        const ctx = await buildUserContext(fakeReq)

        expect(ctx.user.roles).toEqual([])
    })
})
