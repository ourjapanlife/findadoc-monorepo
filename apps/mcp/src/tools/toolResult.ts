import { classifyUpstreamError, upstreamFailureMessage } from '../core/upstreamError.js'

export interface ToolTextResult {
    [key: string]: unknown
    content: Array<{ type: 'text', text: string }>
    isError?: boolean
}

/** A tool answer that is one JSON document. */
export function jsonResult(data: unknown): ToolTextResult {
    return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] }
}

/** A tool error with a fixed message. */
export function errorResult(text: string): ToolTextResult {
    return { content: [{ type: 'text', text }], isError: true }
}

/**
 * A tool error for a failed API call. It names invalid fields or says the API could not
 * answer, and never repeats the upstream message, which holds the request and response.
 */
export function failureResult(action: string, error: unknown): ToolTextResult {
    return errorResult(`Failed to ${action}: ${upstreamFailureMessage(classifyUpstreamError(error))}`)
}
