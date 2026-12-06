#!/usr/bin/env bash
# Checks the Amplify rules on the live site after an infra deploy. A rule cannot be tested before
# that: previews use the production app's rules. Fails on a wrong status or a redirect loop.
#
# Usage: check-site-rules.sh https://www.findadoc.jp
set -euo pipefail

BASE_URL="${1:?base URL}"
ATTEMPTS="${ATTEMPTS:-6}"
WAIT_SECONDS=30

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

check() {
    local failed=0
    local path expected actual
    while read -r path expected; do
        actual=$(final_status "$path")
        if [ "$actual" = "$expected" ]; then
            echo "ok   ${path} ${actual}"
        else
            echo "FAIL ${path} expected ${expected}, got ${actual}"
            failed=1
        fi
    done <<'EOF'
/ 200
/about 200
/about/ 200
/tokyo/ 200
/ja-JP/about/ 200
/not-a-page 404
/not-a-page/ 404
/clinic 404
EOF

    # A slashed URL serves the page, whose canonical is the slashless URL.
    # Read the whole page first: under pipefail, `curl | grep -q` fails when grep stops reading early.
    # A failed request fails the check even if it left part of the page behind.
    local body
    if body=$(curl -s "${BASE_URL}/about/") &&
        grep -q '<link rel="canonical" href="https://www.findadoc.jp/about"' <<< "$body"; then
        echo 'ok   /about/ canonical is /about'
    else
        echo 'FAIL /about/ canonical is not https://www.findadoc.jp/about'
        failed=1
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

echo "Site rules check failed. Roll back the last rule change in infra/lib/webStack.ts."
exit 1
