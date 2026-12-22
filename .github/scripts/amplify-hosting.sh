#!/usr/bin/env bash
# Publish a built site to an Amplify app made by AmplifySiteStack, or delete a preview branch.
# Usage: amplify-hosting.sh deploy <app-name> <branch> <publish-dir>
#        amplify-hosting.sh delete <app-name> <branch>
set -euo pipefail

REGION="${AWS_REGION:-ap-northeast-1}"
ACTION="${1:-}"
APP_NAME="${2:-}"
BRANCH="${3:-}"
PUBLISH_DIR="${4:-}"

if [[ "$ACTION" != "deploy" && "$ACTION" != "delete" ]]; then
    echo "usage: amplify-hosting.sh deploy <app-name> <branch> <publish-dir> | delete <app-name> <branch>" >&2
    exit 1
fi
if [[ -z "$APP_NAME" || -z "$BRANCH" ]]; then
    echo "app name and branch name are required" >&2
    exit 1
fi
if [[ "$ACTION" == "deploy" && -z "$PUBLISH_DIR" ]]; then
    echo "publish directory is required" >&2
    exit 1
fi

# The name is compared as data, so a quote in it cannot break the lookup.
APP_ID="$(aws amplify list-apps --region "$REGION" --output json     | jq -r --arg name "$APP_NAME" '[.apps[] | select(.name == $name) | .appId][0] // empty')"
if [[ -z "$APP_ID" ]]; then
    if [[ "$ACTION" == "delete" ]]; then
        echo "${APP_NAME} is not deployed; nothing to delete"
        exit 0
    fi
    echo "${APP_NAME} is not deployed. Deploy its CDK stack first." >&2
    exit 1
fi

if [[ "$ACTION" == "delete" ]]; then
    if ! OUTPUT="$(aws amplify delete-branch --region "$REGION" --app-id "$APP_ID" --branch-name "$BRANCH" 2>&1)"; then
        if [[ "$OUTPUT" == *NotFoundException* ]]; then
            echo "no Amplify branch ${BRANCH}"
        else
            echo "$OUTPUT" >&2
            exit 1
        fi
    fi
    exit 0
fi

if [[ ! -f "${PUBLISH_DIR}/index.html" ]]; then
    echo "missing ${PUBLISH_DIR}/index.html. Build the app first." >&2
    exit 1
fi

if ! aws amplify get-branch --region "$REGION" --app-id "$APP_ID" --branch-name "$BRANCH" >/dev/null 2>&1; then
    aws amplify create-branch \
        --region "$REGION" \
        --app-id "$APP_ID" \
        --branch-name "$BRANCH" \
        --stage DEVELOPMENT \
        --no-enable-auto-build
fi

ZIP_PATH="${RUNNER_TEMP:-/tmp}/site.zip"
rm -f "$ZIP_PATH"
( cd "$PUBLISH_DIR" && zip -qr "$ZIP_PATH" . )

# Prints why a job failed: each step's status and Amplify's reason.
explain_job() {
    aws amplify get-job --region "$REGION" --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$1" \
        --query 'job.steps[].[stepName, status, statusReason]' --output text >&2 || true
}

# Publishes the zip once. Returns 0 when live, 1 when Amplify failed the job, 2 when it never finished.
publish_once() {
    local deployment job_id upload_url status
    deployment="$(aws amplify create-deployment --region "$REGION" --app-id "$APP_ID" --branch-name "$BRANCH" --output json)"
    job_id="$(echo "$deployment" | jq -r .jobId)"
    upload_url="$(echo "$deployment" | jq -r .zipUploadUrl)"
    curl --fail --silent --show-error --retry 3 -H "Content-Type: application/zip" --upload-file "$ZIP_PATH" "$upload_url"
    aws amplify start-deployment --region "$REGION" --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$job_id"

    for _ in $(seq 1 90); do
        status="$(aws amplify get-job --region "$REGION" --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$job_id" --query 'job.summary.status' --output text)"
        echo "job ${job_id}: ${status}"
        case "$status" in
            SUCCEED)
                return 0
                ;;
            FAILED|CANCELLED)
                echo "Amplify job ${job_id} ${status}" >&2
                explain_job "$job_id"
                return 1
                ;;
        esac
        sleep 10
    done
    echo "Amplify job ${job_id} did not finish" >&2
    return 2
}

# A job can fail at once while CloudFormation updates the same app, as when an infra deploy runs
# alongside this publish. Try once more after a pause; a broken build fails twice.
result=0
publish_once || result=$?
if [[ "$result" -eq 1 ]]; then
    echo "Retrying the publish in 60 seconds" >&2
    sleep 60
    result=0
    publish_once || result=$?
fi
if [[ "$result" -ne 0 ]]; then
    exit 1
fi

DOMAIN="$(aws amplify get-app --region "$REGION" --app-id "$APP_ID" --query 'app.defaultDomain' --output text)"
URL="https://${BRANCH}.${DOMAIN}"
echo "url=${URL}"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    echo "url=${URL}" >> "$GITHUB_OUTPUT"
fi
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    echo "Site: ${URL}" >> "$GITHUB_STEP_SUMMARY"
fi
