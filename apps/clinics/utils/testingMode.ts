/**
 * Testing mode lets Playwright sign in without the Auth0 page: the e2e build reads the Auth0 test
 * user's access token from a cookie, and the API still verifies that token. Only the e2e build
 * sets `NUXT_IS_TESTING_MODE`; the deploy workflow never does (`tests/testingMode.test.ts`).
 */

/** The cookie the e2e setup writes the access token to, the same name the site's specs use. */
export const TEST_ACCESS_TOKEN_COOKIE = 'auth_token'

/** True only for the exact value `true`, so an empty or stray setting stays off. */
export function isTestingModeValue(value: unknown): boolean {
    return value === true || value === 'true'
}
