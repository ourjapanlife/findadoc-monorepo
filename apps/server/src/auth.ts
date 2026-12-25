import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { GraphQLError, type GraphQLResolveInfo } from 'graphql'
import fastifyJwt, { type FastifyJWTOptions } from '@fastify/jwt'
import buildGetJwks from 'get-jwks'

import { logger, errorLogFields } from './logger.js'
import { clientIpFrom, viewerCountryFrom } from '@findadoc/utils'
import { envVariables } from '../utils/environmentVariables.js'

// These are the different roles that a user can have in the system. 
// A role comes with a set of permissions or scopes to save having to define them every time. 
export enum Role {
    Admin = 'Admin',
    Moderator = 'Moderator',
    Dev = 'Dev',
    User = 'User',
    // Derived by the API from a claimed clinic_memberships row (src/booking/facilityRoles.ts).
    // Never read from the Auth0 token.
    FacilityOwner = 'FacilityOwner',
    FacilityStaff = 'FacilityStaff'
}

// These are the different scopes or permissions that are available in the system.
// For example, a user with the `read:facilities` scope can read facilities data.
export enum Scope {
    'read:healthcareprofessionals' = 'read:healthcareprofessionals',
    'write:healthcareprofessionals' = 'write:healthcareprofessionals',
    'delete:healthcareprofessionals' = 'delete:healthcareprofessionals',
    // Delete a professional permanently, for a request to erase their data. Admins only: moderators archive.
    'purge:healthcareprofessionals' = 'purge:healthcareprofessionals',
    'read:facilities' = 'read:facilities',
    'write:facilities' = 'write:facilities',
    'delete:facilities' = 'delete:facilities',
    'read:submissions' = 'read:submissions',
    'write:submissions' = 'write:submissions',
    'delete:submissions' = 'delete:submissions',
    'read:logs' = 'read:logs',
    'write:logs' = 'write:logs',
    'read:profile' = 'read:profile',
    'write:posts' = 'write:posts',
    'read:users' = 'read:users',
    'write:users' = 'write:users',
    'delete:users' = 'delete:users',
    'create:submissions' = 'create:submissions',
    'create:bookings' = 'create:bookings',
    'write:clinic_memberships' = 'write:clinic_memberships',
    // Decide listing claims, owner and doctor change requests, and doctor license checks.
    'write:listing_claims' = 'write:listing_claims',
    'read:own_clinic_bookings' = 'read:own_clinic_bookings',
    'write:own_clinic_bookings' = 'write:own_clinic_bookings',
    'write:own_clinic_availability' = 'write:own_clinic_availability',
    'write:own_clinic_settings' = 'write:own_clinic_settings',
    'write:own_clinic_memberships' = 'write:own_clinic_memberships'
}

// These are the different permissions or "scopes" that are associated with each role.
// For example, an admin might have permissions to read, write, and delete healthcare professionals,
// while a user might only have permission to read their own profile and posts.
// A user can have separate scopes from their roles, so we need to check both.
// Setting up any clinic's account: its members and interpretation. It reads no booking.
// Only admins hold it; moderators manage the directory and never see a booking. Clinic owners
// and staff reach their own clinic's bookings through clinic_memberships (src/booking/access.ts).
const ALL_CLINIC_SCOPES: readonly Scope[] = [Scope['write:clinic_memberships']]

// Only the Admin role holds these, in every environment. A token scope or another role cannot grant them.
const ADMIN_ROLE_SCOPES: readonly Scope[] = [Scope['purge:healthcareprofessionals']]

// Removed scopes. An Auth0 token may still name them; they are dropped.
const RETIRED_SCOPES: readonly string[] = [
    'read:bookings', 'write:clinic_availability', 'read:reservations', 'write:reservations'
]

// Own-clinic scopes come only from FacilityOwner and FacilityStaff. A scope alone does not
// name a clinic: the booking services still check the facility (src/booking/access.ts).
const OWN_CLINIC_SCOPES: readonly Scope[] = [
    Scope['read:own_clinic_bookings'], Scope['write:own_clinic_bookings'], Scope['write:own_clinic_availability'],
    Scope['write:own_clinic_settings'], Scope['write:own_clinic_memberships']
]

/** Roles the API derives from clinic_memberships. A token that names them is ignored. */
export const FACILITY_ROLES: readonly Role[] = [Role.FacilityOwner, Role.FacilityStaff]

const roleScopes: Record<Role, Scope[]> = {
    [Role.Admin]: [
        Scope['read:healthcareprofessionals'], Scope['write:healthcareprofessionals'], Scope['delete:healthcareprofessionals'],
        Scope['read:facilities'], Scope['write:facilities'], Scope['delete:facilities'],
        Scope['read:submissions'], Scope['write:submissions'], Scope['delete:submissions'],
        Scope['read:users'], Scope['write:users'], Scope['delete:users'],
        Scope['read:profile'], 
        Scope['write:posts'],
        Scope['read:logs'], Scope['write:logs'],
        Scope['create:bookings'], Scope['write:clinic_memberships'], Scope['write:listing_claims'],
        Scope['purge:healthcareprofessionals']
    ],
    [Role.Moderator]: [
        Scope['read:healthcareprofessionals'], Scope['write:healthcareprofessionals'], Scope['delete:healthcareprofessionals'],
        Scope['read:facilities'], Scope['write:facilities'], Scope['delete:facilities'],
        Scope['read:submissions'], Scope['write:submissions'], Scope['delete:submissions'],
        Scope['read:profile'], 
        Scope['write:posts'],
        Scope['create:bookings'], Scope['write:listing_claims']
    ],
    [Role.Dev]: [
        Scope['read:healthcareprofessionals'], Scope['write:healthcareprofessionals'], Scope['delete:healthcareprofessionals'],
        Scope['read:facilities'], Scope['write:facilities'], Scope['delete:facilities'],
        Scope['read:submissions'], Scope['write:submissions'], Scope['delete:submissions'],
        Scope['read:users'], Scope['write:users'], Scope['delete:users'],
        Scope['read:profile'], 
        Scope['write:posts'],
        Scope['read:logs'], Scope['write:logs'],
        Scope['create:bookings'], Scope['write:clinic_memberships'], Scope['write:listing_claims']
    ],
    [Role.User]: [
        Scope['read:healthcareprofessionals'], 
        Scope['read:facilities'], 
        Scope['create:submissions'],
        Scope['create:bookings'],
        Scope['read:profile']
    ],
    [Role.FacilityOwner]: [
        Scope['read:own_clinic_bookings'], Scope['write:own_clinic_bookings'], Scope['write:own_clinic_availability'],
        Scope['write:own_clinic_settings'], Scope['write:own_clinic_memberships']
    ],
    [Role.FacilityStaff]: [
        Scope['read:own_clinic_bookings'], Scope['write:own_clinic_bookings'], Scope['write:own_clinic_availability']
    ]
}

export interface User {
    sub: string
    name: string
    email: string
    /** True only when the token carries Auth0's email_verified claim (see EMAIL_VERIFIED_CLAIM). */
    emailVerified?: boolean
    roles: Role[]
    scope: string
    [key: string]: unknown // Allow additional properties
}

/**
 * Effective API scopes for this user: JWT `scope` claim plus scopes implied by roles,
 * with production non-admin/moderator stripping applied (same rules as {@link authorize}).
 * Only admins keep the every-clinic account scope. Own-clinic scopes come only from
 * FacilityOwner and FacilityStaff, which the API adds from clinic_memberships.
 */
export function getEffectiveScopes(user: User | null | undefined): Scope[] {
    if (!user) {
        return []
    }

    // The token cannot grant own-clinic scopes. They come from the derived facility roles.
    const currentUserScopes = ((user.scope?.split(/\s+/).filter(Boolean) ?? []) as Scope[])
        .filter(scope => !OWN_CLINIC_SCOPES.includes(scope) && !RETIRED_SCOPES.includes(scope))
    const currentUserRoles = (user.roles as Role[]) || []

    const currentUserScopesFromRoles = currentUserRoles.flatMap(role => roleScopes[role] ?? [])
    let merged = [...currentUserScopes, ...currentUserScopesFromRoles]

    // A token scope cannot grant every clinic's account either. Dev keeps it only off production.
    const keepsAllClinics = currentUserRoles.includes(Role.Admin)
        || (!envVariables.isProduction() && currentUserRoles.includes(Role.Dev))
    if (!keepsAllClinics) {
        merged = merged.filter(scope => !ALL_CLINIC_SCOPES.includes(scope))
    }

    if (!currentUserRoles.includes(Role.Admin)) {
        merged = merged.filter(scope => !ADMIN_ROLE_SCOPES.includes(scope))
    }

    if (envVariables.isProduction() &&
        !currentUserRoles.includes(Role.Admin) &&
        !currentUserRoles.includes(Role.Moderator)) {
        merged = merged.filter(scope =>
            scope.startsWith('read:')
            || scope === Scope['create:submissions']
            || scope === Scope['create:bookings']
            || OWN_CLINIC_SCOPES.includes(scope))
    }

    return [...new Set(merged)]
}

/**
 * Whether the user holds this scope, without logging the check. Under the testing
 * environment it is true, as authorize is, so local tests act as a moderator.
 */
export function holdsScope(user: User | null | undefined, scope: Scope): boolean {
    if (envVariables.isTestingEnvironment()) {
        return true
    }
    return getEffectiveScopes(user).includes(scope)
}

/**
 * Moderator notes on a facility, such as where its insurance answer came from, are
 * internal. Only users who can edit facilities (moderators and admins) read them.
 */
export function canReadModeratorNotes(user: User | null | undefined): boolean {
    return getEffectiveScopes(user).includes(Scope['write:facilities'])
}

/**
 * Archived facilities are kept but hidden from the public. Only users who can edit
 * facilities (moderators and admins) read them, their reason, or a list that includes them.
 */
export function canReadArchivedFacilities(user: User | null | undefined): boolean {
    return getEffectiveScopes(user).includes(Scope['write:facilities'])
}

/** Like canReadArchivedFacilities, for users who can edit healthcare professionals. */
export function canReadArchivedProfessionals(user: User | null | undefined): boolean {
    return getEffectiveScopes(user).includes(Scope['write:healthcareprofessionals'])
}

export interface UserContext {
    user: User
    clientIp?: string
    /** Two-letter country from CloudFront, such as `JP`. Undefined off the edge. See booking/region.ts. */
    viewerCountry?: string
}

type ScopeMatch = 'every' | 'any'

/**
 * Shared by authorize and authorizeAnyScope. Effective scopes are computed once, and the check logs
 * one result for the whole list, so a grant on one accepted scope logs no denial for another.
 */
function checkScopes(user: User, scopes: Scope[], match: ScopeMatch): boolean {
    try {
        // Check if we're in a testing environment such as CI/CD or local testing
        // In these cases, we want to skip auth checks to allow for easier testing.
        if (envVariables.isTestingEnvironment()) {
            return true
        }

        if (!user) {
            logger.warn('Auth: User is not defined')
            return false
        }

        const allUserScopes = getEffectiveScopes(user)
        const currentUserRoles = (user.roles as Role[]) || []

        const grantedScopes = scopes.filter(scope => allUserScopes.includes(scope))
        const isAuthorized = match === 'every'
            ? grantedScopes.length === scopes.length
            : grantedScopes.length > 0

        if (!isAuthorized) {
            logger.warn(`Auth: ❌ User ${user.sub} is NOT authorized for the required scopes: ${scopes.join(', ')}`)
            logger.warn(`Auth: User's current roles ${currentUserRoles.join(', ')} and scopes: ${allUserScopes.join(', ')}.`)
        } else {
            const loggedScopes = match === 'every' ? scopes : grantedScopes
            logger.info(`Auth: ✅ User ${user.sub} is authorized for the required scopes: ${loggedScopes.join(', ')}`)
        }

        return isAuthorized
    } catch (err) {
        // Have we updated roles in Auth0 that don't match our required scopes?
        logger.error('Error parsing user object', errorLogFields(err))
        return false
    }
}

/**
 * Checks if the user is authorized for the given scope.
 * @param request - The Fastify request object containing the decoded JWT.
 * @param requiredScope - The scope to check for authorization. Ex. `read:facilities` or `write:healthcareprofessionals`.
 * @returns {boolean} - True if authorized, false otherwise.
 */
export function authorize(user: User, requiredScopes: Scope[]): boolean {
    return checkScopes(user, requiredScopes, 'every')
}

/**
 * True when the user holds at least one of the accepted scopes. One check for the whole list,
 * so a user allowed by a later scope gets no denial warning for an earlier one.
 * An empty list allows no one, even under the testing bypass.
 */
export function authorizeAnyScope(user: User, acceptedScopes: Scope[]): boolean {
    if (acceptedScopes.length === 0) {
        return false
    }
    return checkScopes(user, acceptedScopes, 'any')
}

/** JWT-less requests are stamped with this sub (see initializeAuth). */
export const ANONYMOUS_USER_SUB = 'Anonymous User'

type Resolver<TParent, TArgs, TContext, TResult> =
    (parent: TParent, args: TArgs, context: TContext, info: GraphQLResolveInfo) => TResult

function guardResolver<TParent, TArgs, TContext extends UserContext, TResult>(
    isAllowed: (user: User) => boolean,
    resolver: Resolver<TParent, TArgs, TContext, TResult>
): Resolver<TParent, TArgs, TContext, TResult> {
    return (parent, args, context, info) => {
        if (!isAllowed(context.user)) {
            throw new GraphQLError('User is not authorized', {
                extensions: { code: 'UNAUTHORIZED', http: { status: 403 } }
            })
        }

        return resolver(parent, args, context, info)
    }
}

/** True when the request carried a real Auth0 token (not the anonymous stub). */
export function isAuthenticatedUser(user: User | null | undefined): boolean {
    if (user === null || user === undefined) {
        return false
    }
    if (typeof user.sub !== 'string' || user.sub.trim() === '') {
        return false
    }
    return user.sub !== ANONYMOUS_USER_SUB
}

/**
 * Wraps a resolver so it runs only for a user who has every listed scope.
 * Anyone else gets UNAUTHORIZED with HTTP 403. Sentry skips that code (see server.ts).
 * @param requiredScopes - The scope, or scopes, the resolver needs. Ex. `Scope['read:facilities']`.
 * @param resolver - The resolver to run once the user is authorized.
 */
export function withScope<TParent, TArgs, TContext extends UserContext, TResult>(
    requiredScopes: Scope | Scope[],
    resolver: Resolver<TParent, TArgs, TContext, TResult>
): Resolver<TParent, TArgs, TContext, TResult> {
    const scopes = Array.isArray(requiredScopes) ? requiredScopes : [requiredScopes]

    return guardResolver(user => authorize(user, scopes), resolver)
}

/**
 * Any signed-in user, with no scope required. myBookingClinics uses this: it claims
 * pending invites and returns an empty list to someone with no clinic.
 */
export function withAuthenticatedUser<TParent, TArgs, TContext extends UserContext, TResult>(
    resolver: Resolver<TParent, TArgs, TContext, TResult>
): Resolver<TParent, TArgs, TContext, TResult> {
    return guardResolver(user => envVariables.isTestingEnvironment() || isAuthenticatedUser(user), resolver)
}

/**
 * Like withScope, but also rejects the anonymous stub user.
 * Staff booking list, download, and the availability calendar use this.
 * Patient intake stays on withScope so a signed-out visitor can book.
 */
export function withAuthenticatedScope<TParent, TArgs, TContext extends UserContext, TResult>(
    requiredScopes: Scope | Scope[],
    resolver: Resolver<TParent, TArgs, TContext, TResult>
): Resolver<TParent, TArgs, TContext, TResult> {
    const scopes = Array.isArray(requiredScopes) ? requiredScopes : [requiredScopes]

    return guardResolver(user => {
        if (envVariables.isTestingEnvironment()) {
            return authorize(user, scopes)
        }
        return isAuthenticatedUser(user) && authorize(user, scopes)
    }, resolver)
}

/**
 * Like withScope, but one of the listed scopes is enough.
 * @param acceptedScopes - Any one of these lets the resolver run.
 * @param resolver - The resolver to run once the user is authorized.
 */
export function withAnyScope<TParent, TArgs, TContext extends UserContext, TResult>(
    acceptedScopes: Scope[],
    resolver: Resolver<TParent, TArgs, TContext, TResult>
): Resolver<TParent, TArgs, TContext, TResult> {
    return guardResolver(user => authorizeAnyScope(user, acceptedScopes), resolver)
}

/** Namespaced email claims. Clinic invites are claimed only when the email is verified. */
export const EMAIL_CLAIM = 'https://findadoc.jp/email'
export const EMAIL_VERIFIED_CLAIM = 'https://findadoc.jp/email_verified'

// This function builds the user context from the FastifyRequest object so it can be used in the graphQL resolvers.
export async function buildUserContext(req: FastifyRequest): Promise<UserContext> {
    const userFromRequest = req?.user as User
    const tokenRoles = userFromRequest?.['https://findadoc.jp/roles'] as Role[] || userFromRequest?.roles as Role[] || []

    return {
        user: {
            sub: userFromRequest?.sub,
            name: userFromRequest?.name,
            // Access tokens carry email only through the namespaced claims an Auth0 Action adds.
            email: (userFromRequest?.[EMAIL_CLAIM] as string | undefined) ?? userFromRequest?.email,
            emailVerified: userFromRequest?.[EMAIL_VERIFIED_CLAIM] === true,
            scope: userFromRequest?.scope || '',
            // These are custom roles defined in the Auth0 dashboard
            // They are JWT recommended prefixes with https://findadoc.jp/roles to avoid conflicts with standard JWT claims
            // Facility roles are derived from clinic_memberships per request, never taken from the token.
            roles: tokenRoles.filter(role => !FACILITY_ROLES.includes(role))
        } satisfies User,
        clientIp: clientIpFrom(req, envVariables.edgeSharedSecret()),
        viewerCountry: viewerCountryFrom(req, envVariables.edgeSharedSecret())
    } satisfies UserContext
}

// This function intializes the auth server integration. 
// It sets up the JWT authentication and verifies the token on every request.
/** Body for a request whose bearer token does not verify, in GraphQL error shape so clients read the code. */
export const INVALID_TOKEN_RESPONSE = {
    errors: [{ message: 'Invalid or expired token', extensions: { code: 'UNAUTHENTICATED' } }]
} as const

/**
 * Verifies the bearer token on every request. No header means the anonymous user.
 * A header that does not verify (malformed, expired, wrong issuer) is the client's fault,
 * so it gets 401 UNAUTHENTICATED instead of reaching the context builder with no user.
 */
/** Body for a request whose token could not be checked because the signing keys could not be loaded. */
export const KEY_SERVICE_UNAVAILABLE_RESPONSE = {
    errors: [{ message: 'Sign-in could not be checked. Try again.', extensions: { code: 'SERVICE_UNAVAILABLE' } }]
} as const

/**
 * The Auth0 signing keys could not be loaded, so the token was never checked. That is our failure,
 * not the client's, so it must not answer 401 the way a bad token does.
 */
export class KeyServiceUnavailableError extends Error {
    readonly code: string

    constructor(code: string) {
        super('Signing keys unavailable')
        this.name = 'KeyServiceUnavailableError'
        this.code = code
    }
}

// get-jwks codes that mean the token itself is wrong: no key with its kid, or a domain we do not trust.
const TOKEN_KEY_ERROR_CODES: ReadonlySet<string> = new Set(['JWK_NOT_FOUND', 'DOMAIN_NOT_ALLOWED'])

function errorCodeOf(error: unknown): string | undefined {
    const code = error instanceof Error ? (error as { code?: unknown }).code : undefined
    return typeof code === 'string' ? code : undefined
}

/**
 * Loads the public key for a token. A token whose key is not in the set stays a token error (401).
 * Any other failure (Auth0 unreachable, a bad response) becomes KeyServiceUnavailableError.
 */
export async function loadTokenKey(loadKey: () => Promise<string>): Promise<string> {
    try {
        return await loadKey()
    } catch (error) {
        const code = errorCodeOf(error)
        if (code !== undefined && TOKEN_KEY_ERROR_CODES.has(code)) {
            throw error
        }
        throw new KeyServiceUnavailableError(code ?? 'KEY_FETCH_FAILED')
    }
}

export async function authenticateRequest(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    const authHeader = request.headers.authorization
    if (authHeader === undefined || authHeader === '') {
        request.user = {
            sub: ANONYMOUS_USER_SUB,
            name: 'Anonymous',
            email: '',
            roles: [Role.User],
            scope: ''
        } satisfies User
        return
    }

    try {
        await request.jwtVerify()
    } catch (err) {
        if (err instanceof KeyServiceUnavailableError) {
            logger.error('Could not load the signing keys to check a bearer token', errorLogFields(err))
            await reply.code(503).send(KEY_SERVICE_UNAVAILABLE_RESPONSE)
            return
        }
        logger.warn('Rejected an invalid bearer token', errorLogFields(err))
        await reply.code(401).send(INVALID_TOKEN_RESPONSE)
    }
}

/** The Auth0 tenant that signs our tokens. Its issuer claim ends with a slash. */
export const AUTH0_ISSUER = 'https://findadoc.jp.auth0.com/'

/** The API identifier in Auth0. Access tokens the apps request for the API name it in `aud`. */
export const AUTH0_API_AUDIENCE = 'findadoc'

/**
 * Options for `@fastify/jwt`. A token must be RS256, come from our tenant, and name this API as
 * its audience, so an ID token or a token issued for another API in the tenant is refused.
 * @param loadKey - Loads the public key for a token's `kid` and `alg`.
 */
export function bearerTokenOptions(loadKey: (kid: string, alg: string) => Promise<string>): FastifyJWTOptions {
    return {
        decode: { complete: true },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- @fastify/jwt types the decoded token as any
        secret: async (request: any, token: any) => {
            const { kid, alg } = token.header

            return loadTokenKey(() => loadKey(kid, alg))
        },
        verify: {
            algorithms: ['RS256'],
            allowedIss: AUTH0_ISSUER,
            allowedAud: AUTH0_API_AUDIENCE,
            requiredClaims: ['iss', 'aud', 'exp']
        }
    }
}

export async function initializeAuth(fastify: FastifyInstance) {
    logger.debug('🔓 Initializing Auth system...')

    if (envVariables.isTestingEnvironment()) {
        logger.info('Auth: Testing environment detected! Skipping auth checks.') 
    }

    const getJwks = buildGetJwks()

    await fastify.register(fastifyJwt, bearerTokenOptions((kid, alg) => getJwks.getPublicKey({
        kid,
        domain: AUTH0_ISSUER,
        alg
    })))

    fastify.addHook('preHandler', authenticateRequest)

    logger.debug('🔐 Initialized Auth system.')
}
