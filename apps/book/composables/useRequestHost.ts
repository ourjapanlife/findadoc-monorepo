/** `host:port` and the hostname of the page. The app renders in the browser only. */
export function useRequestHost(): { host: string, hostname: string } {
    return { host: window.location.host, hostname: window.location.hostname }
}
