/** The signed-in user's effective scopes. Set by the session gate before any page renders. */
export function useAdminScopes() {
    return useState<string[]>('adminScopes', () => [])
}
