#!/usr/bin/env bash
# Publish apps/web/.output/public to a StaticSiteStack bucket (infra/lib/staticSiteStack.ts), or
# delete a preview (#253).
# Usage: static-site.sh deploy <site> [<preview-label>]
#        static-site.sh delete <site> <preview-label>
# <site> is the stack's name (web, web-preview). A preview label is pr-<number>-<app>.
set -euo pipefail

REGION="${AWS_REGION:-ap-northeast-1}"
ACTION="${1:-}"
SITE="${2:-}"
LABEL="${3:-}"
PUBLISH_DIR="${PUBLISH_DIR:-apps/web/.output/public}"

# Hashed build files never change under their name. Everything else: browsers ask each time, and
# CloudFront keeps it until this script invalidates it.
IMMUTABLE="public, max-age=31536000, immutable"
REVALIDATE="public, max-age=0, s-maxage=31536000"

if [[ "$ACTION" != "deploy" && "$ACTION" != "delete" ]] || [[ ! "$SITE" =~ ^[a-z][a-z-]*$ ]]; then
    echo "usage: static-site.sh deploy|delete <site> [<preview-label>]" >&2
    exit 1
fi
if [[ -n "$LABEL" && ! "$LABEL" =~ ^pr-[0-9]+-[a-z]+$ ]]; then
    echo "a preview label is pr-<number>-<app>, not ${LABEL}" >&2
    exit 1
fi
if [[ "$ACTION" == "delete" && -z "$LABEL" ]]; then
    echo "delete needs a preview label; a site bucket is never emptied here" >&2
    exit 1
fi

parameter() {
    aws ssm get-parameter --region "$REGION" --name "/findadoc/static-sites/${SITE}/$1" --query Parameter.Value --output text
}

BUCKET="$(parameter bucket-name)"
DISTRIBUTION="$(parameter distribution-id)"
DOMAIN="$(parameter site-domain)"
DEST="s3://${BUCKET}${LABEL:+/${LABEL}}"
PATHS="${LABEL:+/${LABEL}}/*"

invalidate() {
    local id
    id="$(aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths "$PATHS" \
        --query Invalidation.Id --output text)"
    echo "invalidation ${id} for ${PATHS}"
    aws cloudfront wait invalidation-completed --distribution-id "$DISTRIBUTION" --id "$id"
}

if [[ "$ACTION" == "delete" ]]; then
    aws s3 rm "${DEST}/" --recursive --only-show-errors
    invalidate
    echo "deleted ${LABEL} from ${SITE}"
    exit 0
fi

if [[ ! -f "${PUBLISH_DIR}/index.html" ]]; then
    echo "missing ${PUBLISH_DIR}/index.html. Run pnpm --filter @findadoc/web build first." >&2
    exit 1
fi

# New hashed files first, so no new page points at a file that is not there yet. Then every other
# file, deleting pages the build no longer has. _redirects and serve.json are for Amplify and
# `serve`, not for this site.
if [[ -d "${PUBLISH_DIR}/_nuxt" ]]; then
    aws s3 sync "${PUBLISH_DIR}/_nuxt" "${DEST}/_nuxt" --cache-control "$IMMUTABLE" --only-show-errors
fi
aws s3 sync "$PUBLISH_DIR" "$DEST" \
    --exclude '_nuxt/*' --exclude '_redirects' --exclude 'serve.json' \
    --cache-control "$REVALIDATE" --delete --only-show-errors
invalidate

# Old hashed files go only after CloudFront serves the new pages. A tab still open on the old build
# that asks for a deleted chunk gets a 404, and Nuxt reloads the page.
if [[ -d "${PUBLISH_DIR}/_nuxt" ]]; then
    aws s3 sync "${PUBLISH_DIR}/_nuxt" "${DEST}/_nuxt" --cache-control "$IMMUTABLE" --delete --only-show-errors
fi

URL="https://${LABEL:+${LABEL}.}${DOMAIN}"
echo "url=${URL}"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
    echo "url=${URL}" >> "$GITHUB_OUTPUT"
fi
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
    echo "Site: ${URL}" >> "$GITHUB_STEP_SUMMARY"
fi
