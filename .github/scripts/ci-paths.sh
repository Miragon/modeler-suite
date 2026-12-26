#!/usr/bin/env bash
# The path decisions of CI, so a change runs the jobs it can break and no more:
#   ci-paths.sh affected   which modelers a change reaches (and which of them have an Orca plugin),
#                          and whether it reaches the shared packages, the new-modeler template, the
#                          docs site, the Confluence app and the operations packages, and which
#                          modelers' web apps it changes, for their previews
#   ci-paths.sh modelers   every modeler and every modeler with an Orca plugin (the weekly smokes)
# Each writes key=value lines to $GITHUB_OUTPUT. The event comes from EVENT_NAME and the base commit
# from PULL_REQUEST_BASE_SHA or PUSH_BEFORE_SHA. Whenever there is nothing to compare with, or a
# path fits no rule, everything runs: a wrong guess may cost minutes, never a check that should
# have failed. The repository-level tests (shared-test) run on every change, so a path that only
# they read needs no rule here.
set -euo pipefail

output() {
  echo "$1=$2" >> "${GITHUB_OUTPUT:-/dev/stdout}"
}

lines_to_json() {
  printf '%s' "$1" | jq -cRs 'split("\n") | map(select(length > 0))'
}

all_modelers() {
  local manifest
  for manifest in modelers/*/package.json; do
    [[ -f "$manifest" ]] || continue
    manifest=${manifest#modelers/}
    echo "${manifest%%/*}"
  done
}

with_orca_plugin() {
  local modeler
  while IFS= read -r modeler; do
    if [[ -f "modelers/$modeler/apps/orca/orca-plugin.json" ]]; then echo "$modeler"; fi
  done <<< "$1"
}

# Writes the changed paths, NUL-separated, to the file $1. Fails when there is nothing to compare
# with: a run without a base commit checks everything.
changed_paths() {
  local base
  case "${EVENT_NAME:-}" in
    pull_request) base="${PULL_REQUEST_BASE_SHA:-}" ;;
    push) base="${PUSH_BEFORE_SHA:-}" ;;
    *)
      echo "A ${EVENT_NAME:-local} run checks everything."
      return 1
      ;;
  esac
  if [[ -z "$base" || "$base" =~ ^0+$ ]]; then
    echo "No base commit to compare with: everything runs."
    return 1
  fi
  # Comparing two trees needs the base commit only, not the history in between. --no-renames lists
  # a moved file under its old path too, and -z prints every path as it is, never quoted (a
  # non-ASCII name, a quote), so both still match a pattern below.
  if ! git cat-file -e "$base^{commit}" 2> /dev/null && ! git fetch --no-tags --depth=1 origin "$base"; then
    echo "Cannot fetch the base $base: everything runs."
    return 1
  fi
  if ! git diff --no-renames --name-only -z "$base" HEAD > "$1"; then
    echo "Cannot compare with the base $base: everything runs."
    return 1
  fi
  echo "Compared with $base."
}

# What a changed path reaches: none (only the always-on jobs read it), all (the shared jobs and
# every modeler) or "modeler <name>".
classify() {
  local path=$1 modeler rest
  case "$path" in
    modelers/*/*)
      rest=${path#modelers/}
      modeler=${rest%%/*}
      rest=${rest#*/}
      if [[ ! -f "modelers/$modeler/package.json" ]]; then
        echo all
        return
      fi
      # Only a modeler's own prose is documentation: Markdown under plugins/ feeds the skill drift
      # tests, and a package or the extension ships its README.
      case "$rest" in
        docs/* | LICENSE) echo none ;;
        */*) echo "modeler $modeler" ;;
        *.md) echo none ;;
        *) echo "modeler $modeler" ;;
      esac
      ;;
    # A modeler's unit tests parse every example of its format page.
    docs/modelers/*/*)
      rest=${path#docs/modelers/}
      modeler=${rest%%/*}
      if [[ -f "modelers/$modeler/package.json" ]]; then echo "modeler $modeler"; else echo none; fi
      ;;
    .github/workflows/ci.yml | .github/workflows/vscode-smoke.yml | .github/workflows/orca-smoke.yml) echo all ;;
    .github/actions/* | .github/scripts/*) echo all ;;
    .github/* | docs/* | plugins/* | test/* | extensions/* | .claude-plugin/* | .husky/*) echo none ;;
    LICENSE) echo none ;;
    */*) echo all ;;
    *.md) echo none ;;
    *) echo all ;;
  esac
}

# The template job creates a modeler from plugins/modeler-kit on the packed shared packages and
# borrows a renderer's design-system files (.github/scripts/template-instance.mjs). The paths of the
# `all` class (packages/, the root, .github/) reach it through `everything` in affected.
reaches_template() {
  case "$1" in
    plugins/modeler-kit/*) ;;
    modelers/event-storming/packages/renderer/src/theme/*) ;;
    *) return 1 ;;
  esac
}

# The board shows the other modelers' files in place: its apps bundle every other modeler's packages
# from source, and its tests read their example files and the suffixes their VS Code extensions
# open. A change to one of those runs the board's jobs too, or it could break them on main unseen.
# The modeler's folder is cut off first: a `*` in a case pattern crosses a slash, so
# `modelers/*/example/*` would take a modeler's docs/example/ as well. A modeler's operations package
# is in no app, the board's included (apps/editors/build/aliases.mjs).
reaches_board() {
  case "${1#modelers/*/}" in
    packages/operations/*) return 1 ;;
    packages/* | example/* | apps/vscode/package.json) ;;
    *) return 1 ;;
  esac
}

# The Confluence app (extensions/confluence) bundles every notation's apps/confluence, which mounts
# that modeler's IDE editor on its packages: a change to one of those runs its job. The modeler's
# folder is cut off as in reaches_board, and its operations package is left out as there; a modeler
# without apps/confluence is in no notation list.
reaches_confluence() {
  local rest modeler
  case "$1" in
    extensions/confluence/*) return 0 ;;
    modelers/*/*) ;;
    *) return 1 ;;
  esac
  rest=${1#modelers/}
  modeler=${rest%%/*}
  case "${rest#*/}" in
    apps/confluence/*) ;;
    packages/operations/*) return 1 ;;
    packages/* | apps/ide-editor/*) [[ -f "modelers/$modeler/apps/confluence/package.json" ]] || return 1 ;;
    *) return 1 ;;
  esac
}

# The operations packages' tests run on Windows too (job operations-windows): the kit in
# packages/operations, and each modeler's packages/operations as it lands. A modeler's run on its
# schema model's sources, in a project of its Vitest config, so those start the job as well. The
# modeler's folder is cut off as in reaches_board.
reaches_operations() {
  local modeler
  case "$1" in
    packages/operations/*) return 0 ;;
    modelers/*/*) ;;
    *) return 1 ;;
  esac
  modeler=${1#modelers/}
  modeler=${modeler%%/*}
  case "${1#modelers/*/}" in
    packages/operations/*) ;;
    packages/schema-model/* | vitest.config.ts) [[ -f "modelers/$modeler/packages/operations/package.json" ]] || return 1 ;;
    *) return 1 ;;
  esac
}

# A modeler with a netlify.toml has its web app deployed.
with_deployed_webapp() {
  local modeler
  while IFS= read -r modeler; do
    if [[ -f "modelers/$modeler/netlify.toml" ]]; then echo "$modeler"; fi
  done <<< "$1"
}

# The modelers whose web app a changed path is part of, for the previews of a pull request: a
# modeler's own folder but its prose and its operations package, or a shared package every web app
# bundles. CI, the root's files and the docs run checks and preview nothing.
webapps_changed_by() {
  case "$1" in
    packages/api/* | packages/shell/* | packages/diagram-js/*) all_modelers ;;
    modelers/*/*)
      case "${1#modelers/*/}" in packages/operations/*) return 0 ;; esac
      case "$2" in "modeler "*) echo "${2#modeler }" ;; esac
      ;;
  esac
}

affected() {
  local changed reach path all webapps=""
  local everything=false template=false docs=false confluence=false operations=false modelers=""
  all=$(all_modelers)
  changed=$(mktemp)
  if ! changed_paths "$changed"; then
    everything=true
    webapps=$all
  else
    while IFS= read -r -d '' path; do
      reach=$(classify "$path")
      echo "$path: $reach"
      if reaches_template "$path"; then template=true; fi
      if reaches_board "$path"; then modelers+="board"$'\n'; fi
      if reaches_confluence "$path"; then confluence=true; fi
      if reaches_operations "$path"; then operations=true; fi
      if [[ "$path" == docs/* ]]; then docs=true; fi
      webapps+=$(webapps_changed_by "$path" "$reach")$'\n'
      case "$reach" in
        all) everything=true ;;
        "modeler "*) modelers+="${reach#modeler }"$'\n' ;;
      esac
    done < "$changed"
  fi
  if [[ "$everything" == true ]]; then
    template=true
    docs=true
    confluence=true
    operations=true
    modelers=$all
  fi
  modelers=$(printf '%s' "$modelers" | sort -u | sed '/^$/d')
  webapps=$(with_deployed_webapp "$(printf '%s' "$webapps" | sort -u | sed '/^$/d')")
  echo "Shared jobs: $everything. Template job: $template. Docs: $docs. Confluence: $confluence. Operations: $operations. Modelers: $(printf '%s' "${modelers:-none}" | tr '\n' ' '). Web apps: $(printf '%s' "${webapps:-none}" | tr '\n' ' ')"
  output shared "$everything"
  output template "$template"
  output docs "$docs"
  output confluence "$confluence"
  output operations "$operations"
  output modelers "$(lines_to_json "$modelers")"
  output orca-modelers "$(lines_to_json "$(with_orca_plugin "$modelers")")"
  output webapps "$(lines_to_json "$webapps")"
}

case "${1:-}" in
  affected) affected ;;
  modelers)
    output all-modelers "$(lines_to_json "$(all_modelers)")"
    output orca-modelers "$(lines_to_json "$(with_orca_plugin "$(all_modelers)")")"
    ;;
  *)
    echo "usage: ci-paths.sh affected | modelers" >&2
    exit 2
    ;;
esac
