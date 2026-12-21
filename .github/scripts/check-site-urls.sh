#!/usr/bin/env bash
# Checks how a deployed site answers page URLs, slashed page URLs, and unknown paths.
# Runs on the pull request preview and on www.findadoc.jp after a deploy. Fails on a wrong status,
# a page that redirects, a slashed URL that does not send the visitor to its page, or a redirect loop.
#
# Usage: check-site-urls.sh https://www.findadoc.jp
# SLASHED=0 skips the slashed URLs, which come from the web build, for a check after an infra deploy alone.
# NOT_FOUND_PAGE=1 also checks that a miss serves the site's 404 page, and that a missing .md URL serves
# the markdown 404. Previews use the production app's rules, so only the check after an infra deploy sets
# it until those rules are live everywhere.
# APEX_URL=https://findadoc.jp also checks that the apex answers with a 301 to the same path on www.
# HEADERS=1 also checks the custom headers: security headers on pages, markdown content type and noindex, asset cache.
# PATH_HISTORY=1 also checks that /directory-paths.json is published: the next deploy reads it to redirect
# old clinic and doctor URLs. Only production writes it.
set -euo pipefail

BASE_URL="${1:?base URL}"
ATTEMPTS="${ATTEMPTS:-6}"
WAIT_SECONDS="${WAIT_SECONDS:-30}"
SLASHED="${SLASHED:-1}"
NOT_FOUND_PAGE="${NOT_FOUND_PAGE:-0}"
APEX_URL="${APEX_URL:-}"
HEADERS="${HEADERS:-0}"
PATH_HISTORY="${PATH_HISTORY:-0}"
CANONICAL_ORIGIN='https://www.findadoc.jp'

# Status of the first response, without following redirects.
direct_status() {
    curl -s -o /dev/null -w '%{http_code}' "${BASE_URL}$1" || echo error
}

# Status after following at most five redirects, or "loop" when there are more.
final_status() {
    local code
    if code=$(curl -s -o /dev/null -L --max-redirs 5 -w '%{http_code}' "${BASE_URL}$1"); then
        echo "$code"
    elif [ $? -eq 47 ]; then
        echo loop
    else
        echo error
    fi
}

report() {
    if [ "$2" = "$3" ]; then
        echo "ok   $1 $3"
    else
        echo "FAIL $1 expected $2, got $3"
        return 1
    fi
}

# A slashed page URL answers 200 with a redirect file that sends the visitor to the page.
check_slashed() {
    local page="$1" body
    report "${page}/" 200 "$(direct_status "${page}/")" || return 1
    # Read the whole file first: under pipefail, `curl | grep -q` fails when grep stops reading early.
    if body=$(curl -s "${BASE_URL}${page}/") &&
        grep -qF "<meta http-equiv=\"refresh\" content=\"0; url=${page}\">" <<< "$body" &&
        grep -qF "<link rel=\"canonical\" href=\"${CANONICAL_ORIGIN}${page}\">" <<< "$body"; then
        echo "ok   ${page}/ redirects to ${page}"
    else
        echo "FAIL ${page}/ does not redirect to ${page}"
        return 1
    fi
}

# A miss ends on the site's 404 page, not an empty body.
check_not_found_page() {
    local body
    if body=$(curl -s -L --max-redirs 5 "${BASE_URL}$1") && grep -qi 'Page not Found' <<< "$body"; then
        echo "ok   $1 shows the 404 page"
    else
        echo "FAIL $1 does not show the 404 page"
        return 1
    fi
}

# A missing markdown URL answers 404 with the markdown 404 file, not the HTML page.
check_markdown_not_found() {
    local body
    report "$1" 404 "$(final_status "$1")" || return 1
    if body=$(curl -s -L --max-redirs 5 "${BASE_URL}$1") && grep -qF '# Page not found' <<< "$body" &&
        ! grep -qiF '<html' <<< "$body"; then
        echo "ok   $1 shows the markdown 404"
    else
        echo "FAIL $1 does not show the markdown 404"
        return 1
    fi
}

# A moved path answers with one 301 to its new URL.
check_moved() {
    local result
    result=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "${BASE_URL}$1" || echo error)
    report "$1" "301 $2" "$result"
}

# The apex sends the visitor to the same path on www with one 301.
check_apex_redirect() {
    local result
    result=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "${APEX_URL}$1" || echo error)
    report "${APEX_URL}$1" "301 ${CANONICAL_ORIGIN}$1" "$result"
}

# The response headers of one URL, lower-cased names, without following redirects.
headers_of() {
    curl -s -D - -o /dev/null "${BASE_URL}$1" | tr -d '\r' | tr '[:upper:]' '[:lower:]' || true
}

# A header line is present: check_header <path> <lower-case "name: value" prefix>.
check_header() {
    if grep -qF "$2" <<< "$(headers_of "$1")"; then
        echo "ok   $1 sends $2"
    else
        echo "FAIL $1 does not send $2"
        return 1
    fi
}

check_headers() {
    local failed=0 page asset
    for page in / /tokyo /ja-JP/about; do
        check_header "$page" 'strict-transport-security: max-age=31536000' || failed=1
        check_header "$page" 'x-content-type-options: nosniff' || failed=1
        check_header "$page" "content-security-policy: frame-ancestors 'self'" || failed=1
    done
    check_header /insurance.md 'content-type: text/markdown; charset=utf-8' || failed=1
    check_header /insurance.md 'x-robots-tag: noindex' || failed=1
    check_header /llms.txt 'content-type: text/plain; charset=utf-8' || failed=1
    # One hashed script the home page loads.
    asset=$(curl -s "${BASE_URL}/" | grep -oE '/_nuxt/[A-Za-z0-9_-]+\.js' | head -n 1 || true)
    if [ -n "$asset" ]; then
        check_header "$asset" 'cache-control: public, max-age=31536000, immutable' || failed=1
    else
        echo "FAIL no /_nuxt script found on /"
        failed=1
    fi
    check_header /_nuxt/builds/latest.json 'cache-control: public, max-age=0' || failed=1
    return "$failed"
}

check() {
    local failed=0 page path
    # Pages answer at their slashless URL, with no redirect to the slashed one.
    for page in / /about /terms /search /ja-JP /ja-JP/about /ja-JP/search; do
        report "$page" 200 "$(direct_status "$page")" || failed=1
    done
    if [ "$SLASHED" = 1 ]; then
        for page in /about /terms /ja-JP /ja-JP/about; do
            check_slashed "$page" || failed=1
        done
    fi
    # The site signs nobody in: /login moved for good.
    for path in /login /login/callback; do
        report "$path" 301 "$(direct_status "$path")" || failed=1
    done
    # Booking moved to the book app, with its locale. A `.md` path there moves too: Amplify applies a
    # redirect before the markdown 404 rule.
    check_moved /book/not-a-page.md https://book.findadoc.jp/not-a-page.md || failed=1
    check_moved /ja-JP/book/some-clinic https://book.findadoc.jp/ja-JP/some-clinic || failed=1
    # Unknown paths end in a 404, never a loop.
    for path in /not-a-page /not-a-page/ /clinic /clinic/; do
        report "$path" 404 "$(final_status "$path")" || failed=1
    done
    if [ "$NOT_FOUND_PAGE" = 1 ]; then
        check_not_found_page /not-a-page || failed=1
        check_markdown_not_found /not-a-page.md || failed=1
        check_markdown_not_found /ja-JP/u/not-a-page.md || failed=1
    fi
    if [ "$HEADERS" = 1 ]; then
        check_headers || failed=1
    fi
    if [ "$PATH_HISTORY" = 1 ]; then
        report /directory-paths.json 200 "$(direct_status /directory-paths.json)" || failed=1
    fi
    if [ -n "$APEX_URL" ]; then
        for page in / /about /ja-JP/search; do
            check_apex_redirect "$page" || failed=1
        done
    fi
    return "$failed"
}

for attempt in $(seq 1 "$ATTEMPTS"); do
    echo "Attempt ${attempt} of ${ATTEMPTS}"
    if check; then
        exit 0
    fi
    if [ "$attempt" -lt "$ATTEMPTS" ]; then
        sleep "$WAIT_SECONDS"
    fi
done

echo "Site check failed for ${BASE_URL}."
exit 1
