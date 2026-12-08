/**
 * Whether `dsn` has the shape of a Sentry DSN: `https://<key>@<host>/<projectId>`.
 * A placeholder or a broken secret makes the SDK log an error and drop every event,
 * so the plugin skips init instead. `http:` is accepted only when `allowHttp` is set (dev).
 */
export function isValidSentryDsn(dsn: unknown, allowHttp = false): dsn is string {
    if (typeof dsn !== 'string' || dsn.trim() === '') {
        return false
    }
    let url: URL
    try {
        url = new URL(dsn)
    } catch {
        return false
    }
    const protocolAllowed = url.protocol === 'https:' || (allowHttp && url.protocol === 'http:')
    const projectId = url.pathname.split('/').pop() ?? ''
    return protocolAllowed && url.username !== '' && url.hostname !== '' && /^\d+$/.test(projectId)
}
