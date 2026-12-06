// Amplify gives each branch https://<branch>.<app-id>.amplifyapp.com. Production publishes
// `main`, and a pull request publishes `pr-<number>`. Only our own app id is allowed: anyone
// can create an Amplify app, so a pattern for any app id would trust other people's sites.
const AMPLIFY_APP_ID = /^d[a-z0-9]+$/
const AMPLIFY_BRANCH = /^https:\/\/(?:main|pr-\d+)\.(d[a-z0-9]+)\.amplifyapp\.com$/

// The Route 53 zone is ours. Apex, www, api, docs, mcp, and every clinic
// hostname (`{slug}.findadoc.jp`) share this pattern. One extra label only.
const FINDADOC_HOST = /^https:\/\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\.)?findadoc\.jp$/

// A dev machine: localhost, 127.0.0.1, and `<slug>.localhost` for a clinic page. Only a
// local API answers them. Production refuses them, so that a local site or a Playwright run
// with a moderator token cannot write to production data.
const LOCAL_BROWSER = /^https?:\/\/(?:(?:[a-z0-9]+(?:-[a-z0-9]+)*\.)?localhost|127\.0\.0\.1)(:\d+)?$/

export function isAllowedApiOrigin(
    origin: string | undefined,
    options: { isLocal: boolean, websiteURL: string | undefined, amplifyAppId?: string | undefined }
): boolean {
    if (origin === undefined) {
        return false
    }

    if (options.websiteURL !== undefined && options.websiteURL !== '' && origin === options.websiteURL) {
        return true
    }

    if (FINDADOC_HOST.test(origin) || isOwnAmplifyBranch(origin, options.amplifyAppId)) {
        return true
    }

    return options.isLocal && LOCAL_BROWSER.test(origin)
}

/** A main or pull request branch of our own Amplify app. No configured app id allows none. */
function isOwnAmplifyBranch(origin: string, amplifyAppId: string | undefined): boolean {
    if (amplifyAppId === undefined || !AMPLIFY_APP_ID.test(amplifyAppId)) {
        return false
    }
    return AMPLIFY_BRANCH.exec(origin)?.[1] === amplifyAppId
}
