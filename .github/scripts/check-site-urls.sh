#!/usr/bin/env bash
# Checks how a deployed site answers page URLs, slashed page URLs, and unknown paths.
# Runs on the pull request preview and on www.findadoc.jp after a deploy. Fails on a wrong status,
# a page that redirects, a slashed URL that does not send the visitor to its page, or a redirect loop.
#
# Usage: check-site-urls.sh https://www.findadoc.jp
# SLASHED=0 skips the slashed URLs, which come from the web build, for a check after an infra deploy alone.
set -euo pipefail

BASE_URL="${1:?base URL}"
ATTEMPTS="${ATTEMPTS:-6}"
WAIT_SECONDS="${WAIT_SECONDS:-30}"
SLASHED="${SLASHED:-1}"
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

check() {
    local failed=0 page path
    # Pages answer at their slashless URL, with no redirect to the slashed one.
    for page in / /about /terms /ja-JP /ja-JP/about; do
        report "$page" 200 "$(direct_status "$page")" || failed=1
    done
    if [ "$SLASHED" = 1 ]; then
        for page in /about /terms /ja-JP /ja-JP/about; do
            check_slashed "$page" || failed=1
        done
    fi
    # Unknown paths end in a 404, never a loop.
    for path in /not-a-page /not-a-page/ /clinic /clinic/; do
        report "$path" 404 "$(final_status "$path")" || failed=1
    done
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
