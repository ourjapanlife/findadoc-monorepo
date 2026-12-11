/**
 * What an API failure means for the caller. The API answers a bad id, filter, or enum
 * with a GraphQL error, so the MCP server reads its error codes instead of the message.
 * The graphql-request error message holds the whole request and response, so it is
 * never passed on.
 */
export const UPSTREAM_FAILURE = {
    NOT_FOUND: 'NOT_FOUND',
    INVALID_INPUT: 'INVALID_INPUT',
    UPSTREAM: 'UPSTREAM'
} as const

export type UpstreamFailureKind = typeof UPSTREAM_FAILURE[keyof typeof UPSTREAM_FAILURE]

export interface UpstreamFailure {
    kind: UpstreamFailureKind
    status: 400 | 404 | 502
    /** Field names the API named, such as `prefecture`. */
    fields: string[]
}

const INPUT_ERROR_CODES = new Set(['BAD_USER_INPUT', 'GRAPHQL_VALIDATION_FAILED'])
const FIELD_NAME = /^[A-Za-z][A-Za-z0-9_.]{0,63}$/u

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

function arrayOf(value: unknown): unknown[] {
    return Array.isArray(value) ? value : []
}

/** The `errors` list of a graphql-request ClientError, or empty for any other error. */
function graphqlErrors(error: unknown): Record<string, unknown>[] {
    if (!isRecord(error) || !isRecord(error.response)) { return [] }

    return arrayOf(error.response.errors).filter(isRecord)
}

interface ApiErrorEntry {
    errorCode: unknown
    httpStatus: unknown
    field: unknown
}

function apiErrorEntries(errors: Record<string, unknown>[]): ApiErrorEntry[] {
    return errors.flatMap(entry => {
        const extensions = isRecord(entry.extensions) ? entry.extensions : {}

        return arrayOf(extensions.errors).filter(isRecord).map(item => ({
            errorCode: item.errorCode,
            httpStatus: item.httpStatus,
            field: item.field
        }))
    })
}

function hasInputCode(errors: Record<string, unknown>[]): boolean {
    return errors.some(entry => isRecord(entry.extensions)
        && typeof entry.extensions.code === 'string'
        && INPUT_ERROR_CODES.has(entry.extensions.code))
}

/** Sorts an API failure into not found, invalid input, or an upstream failure. */
export function classifyUpstreamError(error: unknown): UpstreamFailure {
    const errors = graphqlErrors(error)
    const entries = apiErrorEntries(errors)

    if (entries.some(entry => entry.errorCode === 'NOT_FOUND')) {
        return { kind: UPSTREAM_FAILURE.NOT_FOUND, status: 404, fields: [] }
    }

    const inputEntries = entries.filter(entry => entry.httpStatus === 400)

    if (inputEntries.length > 0 || hasInputCode(errors)) {
        const fields = inputEntries
            .map(entry => entry.field)
            .filter((field): field is string => typeof field === 'string' && FIELD_NAME.test(field))

        return { kind: UPSTREAM_FAILURE.INVALID_INPUT, status: 400, fields: [...new Set(fields)] }
    }

    return { kind: UPSTREAM_FAILURE.UPSTREAM, status: 502, fields: [] }
}

/** True when the API said the id names nothing it will show. */
export function isNotFound(error: unknown): boolean {
    return classifyUpstreamError(error).kind === UPSTREAM_FAILURE.NOT_FOUND
}

/** A short message that is safe to show: field names only, never the upstream text. */
export function invalidInputMessage(fields: string[]): string {
    return fields.length > 0 ? `Invalid input: ${fields.join(', ')}.` : 'Invalid input.'
}

export const UPSTREAM_ERROR_MESSAGE = 'The Find a Doc API could not answer. Try again later.'

/** The message for a failure that is not a not-found. */
export function upstreamFailureMessage(failure: UpstreamFailure): string {
    if (failure.kind === UPSTREAM_FAILURE.INVALID_INPUT) {
        return invalidInputMessage(failure.fields)
    }

    return UPSTREAM_ERROR_MESSAGE
}
