#!/usr/bin/env bash
# Deploys a built web app to its Netlify site: to production or, with an alias, as a preview.
#   deploy-webapp.sh <dist> <site id> <message> [alias]
# Needs NETLIFY_AUTH_TOKEN. Prints the URL of the deploy, and nothing else, to stdout.
set -euo pipefail

if [[ $# -lt 3 ]]; then
  echo "usage: deploy-webapp.sh <dist> <site id> <message> [alias]" >&2
  exit 2
fi

dist=$(cd "$1" && pwd)
site_id=$2
message=$3
alias=${4:-}

if [[ -z "$site_id" ]]; then
  echo "::error::No Netlify site id for $dist: set its repository variable NETLIFY_SITE_ID_<MODELER>." >&2
  exit 1
fi

target=(--prod)
if [[ -n "$alias" ]]; then target=(--alias "$alias"); fi

# Outside the repository, where the CLI finds no npm workspaces to choose a site from.
cd "$(mktemp -d)"
# npx fetches the CLI, pinned so it cannot change under a release, and runs no install script of its
# dependencies beside the token.
npx --yes --ignore-scripts netlify-cli@27.16.3 deploy --no-build --dir "$dist" --site "$site_id" \
  "${target[@]}" --message "$message" --json > deploy.json
jq -er .deploy_url deploy.json
