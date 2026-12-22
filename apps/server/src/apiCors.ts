// The Route 53 zone is ours. Apex, www, api, docs, mcp, and every clinic
// hostname (`{slug}.findadoc.jp`) share this pattern. One extra label only.
const FINDADOC_HOST = /^https:\/\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\.)?findadoc\.jp$/

// A dev machine: localhost, 127.0.0.1, and `<slug>.localhost` for a clinic page. Only a
// local API answers them. Production refuses them, so that a local site or a Playwright run
// with a moderator token cannot write to production data.
const LOCAL_BROWSER = /^https?:\/\/(?:(?:[a-z0-9]+(?:-[a-z0-9]+)*\.)?localhost|127\.0\.0\.1)(:\d+)?$/

const REGEXP_SPECIAL = /[.*+?^${}()|[\]\\/-]/g

/**
 * Matches the Amplify branches of our own apps: `https://main.<app-id>.amplifyapp.com` for production
 * and `https://pr-<number>.<app-id>.amplifyapp.com` for a pull request preview. Any Amplify account can
 * publish a `main` branch, so the app id is matched exactly. With no ids, nothing matches.
 */
export function amplifyBranchPattern(appIds: readonly string[]): RegExp | undefined {
    const ids = appIds.filter(id => id !== '').map(id => id.replace(REGEXP_SPECIAL, '\\$&'))

    if (ids.length === 0) {
        return undefined
    }

    return new RegExp(`^https://(?:main|pr-\\d+)\\.(?:${ids.join('|')})\\.amplifyapp\\.com$`)
}

export function isAllowedApiOrigin(
    origin: string | undefined,
    options: { isLocal: boolean, websiteURL: string | undefined, amplifyAppIds: readonly string[] }
): boolean {
    if (origin === undefined) {
        return false
    }

    if (options.websiteURL !== undefined && options.websiteURL !== '' && origin === options.websiteURL) {
        return true
    }

    if (FINDADOC_HOST.test(origin) || amplifyBranchPattern(options.amplifyAppIds)?.test(origin) === true) {
        return true
    }

    return options.isLocal && LOCAL_BROWSER.test(origin)
}
