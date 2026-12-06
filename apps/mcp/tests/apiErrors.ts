import { ClientError } from 'graphql-request'
import { GraphQLError } from 'graphql'

/** Text that only the upstream request and response hold. No error sent to a caller may contain it. */
export const UPSTREAM_SECRET = 'upstream-request-and-response'

export const FACILITY_ID = '0b9f1d3a-6c2e-4f7a-9d1b-2a3c4d5e6f70'
export const PROFESSIONAL_ID = '1c8e2f4b-7d3f-4a8b-8e2c-3b4d5e6f7a81'
export const MISSING_ID = '00000000-0000-0000-0000-000000000000'

/** A graphql-request error carrying one API error with these extensions, as the client throws it. */
export function apiError(extensions: Record<string, unknown>): ClientError {
    return new ClientError(
        {
            status: 200,
            headers: new Headers(),
            body: JSON.stringify({ note: UPSTREAM_SECRET }),
            errors: [new GraphQLError(`Validation Failed ${UPSTREAM_SECRET}`, { extensions })]
        },
        { query: `query GetFacility { ${UPSTREAM_SECRET} }`, variables: { id: MISSING_ID } }
    )
}

/** The API's answer to an id that names no public record. */
export function notFoundError(): ClientError {
    return apiError({ code: 'BAD_USER_INPUT', errors: [{ field: 'id', errorCode: 'NOT_FOUND', httpStatus: 404 }] })
}

/** The API's answer to a filter it refuses. */
export function invalidInputError(field: string): ClientError {
    return apiError({ code: 'BAD_USER_INPUT', errors: [{ field, errorCode: 'INVALID_INPUT', httpStatus: 400 }] })
}

/** Apollo's answer to a variable that is not a valid enum value. */
export function badEnumError(): ClientError {
    return apiError({ code: 'BAD_USER_INPUT' })
}
