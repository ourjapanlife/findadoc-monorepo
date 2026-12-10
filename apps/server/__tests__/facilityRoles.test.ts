import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { faker } from '@faker-js/faker'
import type { GraphQLResolveInfo } from 'graphql'
import { ClinicMemberRole } from '@findadoc/graphql'
import { sharedFacilityIds } from './testSetup.test.js'
import { db } from '../src/kyselyClient.js'
import resolvers from '../src/resolvers.js'
import { Role, Scope, type UserContext } from '../src/auth.js'
import { MEMBERSHIP_ROLE, type BookingAccess } from '../src/booking/access.js'
import { bookingAccessForContext, facilityRolesFrom, withClinicScope } from '../src/booking/facilityRoles.js'
import * as clinicAccessService from '../src/services/clinicAccessService.js'
import { envVariables } from '../utils/environmentVariables.js'
import { logger } from '../src/logger.js'

const info = {} as GraphQLResolveInfo
// Admins invite members to any clinic. They read no booking without a membership (#192).
const admin: BookingAccess = { isAdmin: true, memberships: new Map() }

/** A signed-in person: an Auth0 sub and the verified email an invite is sent to. */
function fakeMember(): { sub: string, email: string } {
    return { sub: `auth0|${faker.string.alphanumeric(24)}`, email: faker.internet.exampleEmail() }
}

// A new context per call, the same as a new request.
function requestFrom({ sub, email }: { sub: string, email: string }): UserContext {
    return { user: { sub, name: faker.person.fullName(), email, emailVerified: true, roles: [Role.User], scope: '' } }
}

async function rolesOf(context: UserContext): Promise<string[]> {
    return (await resolvers.Query.currentUserAccess({}, {}, context)).roles
}

function accessWith(...memberships: [string, typeof MEMBERSHIP_ROLE[keyof typeof MEMBERSHIP_ROLE]][]): BookingAccess {
    return { isAdmin: false, memberships: new Map(memberships) }
}

describe('facilityRolesFrom()', () => {
    it('gives no facility role without a claimed membership', () => {
        expect(facilityRolesFrom(accessWith())).toEqual([])
    })

    it('gives FacilityOwner for an owner row and FacilityStaff for a staff row', () => {
        const [first, second] = [faker.string.uuid(), faker.string.uuid()]
        expect(facilityRolesFrom(accessWith([first, MEMBERSHIP_ROLE.OWNER]))).toEqual([Role.FacilityOwner])
        expect(facilityRolesFrom(accessWith([first, MEMBERSHIP_ROLE.STAFF]))).toEqual([Role.FacilityStaff])
        expect(facilityRolesFrom(accessWith([first, MEMBERSHIP_ROLE.OWNER], [second, MEMBERSHIP_ROLE.STAFF])))
            .toEqual([Role.FacilityOwner, Role.FacilityStaff])
    })
})

describe('facility roles from clinic_memberships', () => {
    const facilityId = () => sharedFacilityIds[0]!

    afterEach(() => {
        vi.restoreAllMocks()
    })

    afterAll(async () => {
        await db.deleteFrom('clinic_memberships').where('facility_id', '=', facilityId()).execute()
    })

    it('gives FacilityStaff on the request after the invite is claimed, and takes it away on removal', async () => {
        const staff = fakeMember()
        const invite = await clinicAccessService.inviteClinicMember(
            { facilityId: facilityId(), email: staff.email, role: ClinicMemberRole.Staff },
            admin,
            'test|admin'
        )
        expect(invite.hasErrors).toBe(false)

        // The first request claims the invite for this verified email.
        expect(await rolesOf(requestFrom(staff)))
            .toContain(Role.FacilityStaff)

        await clinicAccessService.removeClinicMember(invite.data.id, admin)
        expect(await rolesOf(requestFrom(staff)))
            .not.toContain(Role.FacilityStaff)
    })

    it('gives FacilityOwner to a claimed owner', async () => {
        const owner = fakeMember()
        const invite = await clinicAccessService.inviteClinicMember(
            { facilityId: facilityId(), email: owner.email, role: ClinicMemberRole.Owner },
            admin,
            'test|admin'
        )
        expect(invite.hasErrors).toBe(false)

        const roles = await rolesOf(requestFrom(owner))
        expect(roles).toContain(Role.FacilityOwner)
        expect(roles).not.toContain(Role.FacilityStaff)
    })

    it('ignores a facility role that the token claims', async () => {
        const context = requestFrom(fakeMember())
        context.user.scope = 'read:own_clinic_bookings write:own_clinic_memberships'
        const access = await resolvers.Query.currentUserAccess({}, {}, context)

        expect(access.roles).not.toContain(Role.FacilityOwner)
        expect(access.effectiveScopes).not.toContain(Scope['read:own_clinic_bookings'])
    })

    it('lets staff read and edit the calendar, but not manage members or settings', async () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const staff = fakeMember()
        await clinicAccessService.inviteClinicMember(
            { facilityId: facilityId(), email: staff.email, role: ClinicMemberRole.Staff },
            admin,
            'test|admin'
        )
        const resolver = vi.fn(async () => 'ran')
        const outsider = fakeMember()
        const staffRequest = () => requestFrom(staff)
        const outsiderRequest = () => requestFrom(outsider)

        const read = withClinicScope([Scope['read:own_clinic_bookings']], resolver)
        const members = withClinicScope([Scope['write:clinic_memberships'], Scope['write:own_clinic_memberships']], resolver)
        const settings = withClinicScope([Scope['write:own_clinic_settings']], resolver)

        expect(await read({}, {}, staffRequest(), info)).toBe('ran')
        await expect(members({}, {}, staffRequest(), info)).rejects.toThrow('User is not authorized')
        await expect(settings({}, {}, staffRequest(), info)).rejects.toThrow('User is not authorized')
        await expect(read({}, {}, outsiderRequest(), info)).rejects.toThrow('User is not authorized')
        expect(resolver).toHaveBeenCalledTimes(1)
    })

    it('lets a member in on the own-clinic scope with no denial warning for the admin scope (#194)', async () => {
        vi.spyOn(envVariables, 'isTestingEnvironment').mockReturnValue(false)
        const staff = fakeMember()
        await clinicAccessService.inviteClinicMember(
            { facilityId: facilityId(), email: staff.email, role: ClinicMemberRole.Staff },
            admin,
            'test|admin'
        )
        const context = requestFrom(staff)
        // Load the memberships first. The admin probe in bookingAccessFor logs on its own.
        await bookingAccessForContext(context)
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger)
        vi.spyOn(logger, 'info').mockImplementation(() => logger)
        const resolver = withClinicScope(
            [Scope['write:clinic_memberships'], Scope['read:own_clinic_bookings']],
            async () => 'ran'
        )

        expect(await resolver({}, {}, context, info)).toBe('ran')
        expect(warn).not.toHaveBeenCalled()
    })
})
