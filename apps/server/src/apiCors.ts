// Amplify gives each branch https://<branch>.<app-id>.amplifyapp.com.
// Production publishes `main`. A pull request publishes `pr-<number>`. Both go once the site
// and its previews are on CloudFront and Amplify is removed (#253).
const AMPLIFY_BRANCH = /^https:\/\/(?:main|pr-\d+)\.d[a-z0-9]+\.amplifyapp\.com$/

// A pull request preview on CloudFront: one distribution per app, one label per pull request (#253),
// such as https://pr-123-web.preview.findadoc.jp.
const PREVIEW_SITE = /^https:\/\/pr-\d+-[a-z]+\.preview\.findadoc\.jp$/

// The Route 53 zone is ours. Apex, www, api, docs, mcp, and every clinic
// hostname (`{slug}.findadoc.jp`) share this pattern. One extra label only.
const FINDADOC_HOST = /^https:\/\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\.)?findadoc\.jp$/

// A dev machine: localhost, 127.0.0.1, and `<slug>.localhost` for a clinic page. Only a
// local API answers them. Production refuses them, so that a local site or a Playwright run
// with a moderator token cannot write to production data.
const LOCAL_BROWSER = /^https?:\/\/(?:(?:[a-z0-9]+(?:-[a-z0-9]+)*\.)?localhost|127\.0\.0\.1)(:\d+)?$/

export function isAllowedApiOrigin(
    origin: string | undefined,
    options: { isLocal: boolean, websiteURL: string | undefined }
): boolean {
    if (origin === undefined) {
        return false
    }

    if (options.websiteURL !== undefined && options.websiteURL !== '' && origin === options.websiteURL) {
        return true
    }

    if (AMPLIFY_BRANCH.test(origin) || PREVIEW_SITE.test(origin) || FINDADOC_HOST.test(origin)) {
        return true
    }

    return options.isLocal && LOCAL_BROWSER.test(origin)
}
